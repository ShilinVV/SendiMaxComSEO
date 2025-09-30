# Инструкция: Настройка CI/CD для RazDvaVPN

Этот гайд описывает настройку полного цикла Continuous Deployment (CD) с использованием вебхуков GitHub и утилиты `webhook` для автоматического обновления сайта на сервере после каждого `git push` в ветку `deploy`.

**Цель:** Сделать так, чтобы `git push origin deploy` автоматически запускал `git pull`, `npm install` и `npm run build` на тестовом сервере.

---

### Этап 1: Скрипт развертывания (`deploy.sh`)

На сервере должен быть скрипт, который знает, как именно обновлять проект.

1.  **Содержимое файла `deploy.sh`:**
    *Поместите его в корень проекта на сервере: `/var/www/razdvavpn_seo/deploy.sh`*
    ```bash
    #!/bin/bash
    # ОБЯЗАТЕЛЬНО: Прерывать выполнение при любой ошибке
    set -e

    # Скрипт для автоматического развертывания сайта RazDvaVPN

    echo ">>> Запуск скрипта развертывания..."

    # Переходим в директорию проекта
    cd /var/www/razdvavpn_seo || { echo "!!! Не удалось перейти в директорию проекта."; exit 1; }
    echo ">>> Нахожусь в директории $(pwd)"

    # Получаем последние изменения из ветки deploy
    echo ">>> Получаю изменения из GitHub (ветка deploy)..."
    git pull origin deploy

    # Устанавливаем/обновляем зависимости
    echo ">>> Устанавливаю npm зависимости..."
    npm install

    # Собираем проект
    echo ">>> Собираю проект с помощью Astro..."
    npm run build

    echo ">>> Развертывание успешно завершено: $(date)"
    ```
2.  **Сделайте его исполняемым** на сервере:
    ```bash
    chmod +x /var/www/razdvavpn_seo/deploy.sh
    ```

---

### Этап 2: "Слушатель" вебхуков (`webhook`)

#### 2.1. Файл конфигурации (`hooks.json`)

1.  **Содержимое файла `hooks.json`:**
    *Путь на сервере: `/etc/webhook/hooks.json`*
    ```json
    [
      {
        "id": "redeploy-razdvavpn-site",
        "execute-command": "/var/www/razdvavpn_seo/deploy.sh",
        "command-working-directory": "/var/www/razdvavpn_seo/",
        "trigger-rule": {
          "match": {
            "type": "payload-hash-sha256",
            "secret": "E4g8hK2jP5n8rB3q",
            "parameter": {
              "source": "header",
              "name": "X-Hub-Signature-256"
            }
          }
        }
      }
    ]
    ```
2.  Если директории нет, создайте ее: `sudo mkdir -p /etc/webhook`

#### 2.2. Установка `webhook`

(Выполняется на сервере, если еще не установлено)
```bash
cd /tmp
sudo wget https://github.com/adnanh/webhook/releases/download/2.8.0/webhook-linux-amd64.tar.gz
sudo tar -xvzf webhook-linux-amd64.tar.gz
sudo mv webhook-linux-amd64/webhook /usr/local/bin/
webhook --version
```

#### 2.3. Создание сервиса `systemd` (Рекомендуемый способ запуска)

Вместо `nohup` гораздо надежнее использовать сервис `systemd`, который будет автоматически перезапускать `webhook` при сбоях или после перезагрузки сервера.

1.  **Создайте файл сервиса:**
    ```bash
    sudo nano /etc/systemd/system/webhook.service
    ```
2.  **Вставьте в него следующее содержимое:**
    ```ini
    [Unit]
    Description=Webhook server for GitHub deployments
    After=network.target

    [Service]
    ExecStart=/usr/local/bin/webhook -hooks /etc/webhook/hooks.json -verbose
    Restart=always
    RestartSec=3
    User=root

    [Install]
    WantedBy=multi-user.target
    ```
3.  **Активируйте и запустите сервис:**
    ```bash
    sudo systemctl enable webhook.service # Включить автозапуск при старте системы
    sudo systemctl start webhook.service   # Запустить сервис сейчас
    sudo systemctl status webhook.service  # Проверить статус
    ```

---

### Этап 3: Настройка GitHub

1.  В репозитории GitHub перейдите в `Settings` -> `Webhooks` -> `Add webhook`.
2.  Заполните форму:
    *   **Payload URL:** `http://82.202.130.91:9000/hooks/redeploy-razdvavpn-site`
    *   **Content type:** `application/json`
    *   **Secret:** `E4g8hK2jP5n8rB3q` (тот же, что и в `hooks.json`)
3.  Нажмите `Add webhook`.

---

### Устранение неполадок (Troubleshooting)

Если развертывание не работает, вот что мы узнали:

1.  **Сервис `webhook` не запускается (`activating (auto-restart)`)**
    *   **Проблема:** Чаще всего порт `9000` уже занят другим процессом.
    *   **Диагностика:** `sudo lsof -i :9000`. Команда покажет, какой процесс занимает порт.
    *   **Решение:** Если это "зависший" процесс `webhook`, убейте его по PID: `sudo kill [PID]`, а затем перезапустите сервис: `sudo systemctl restart webhook`.

2.  **Сайт не обновляется, хотя в логах `webhook` все хорошо**
    *   **Проблема:** Скрипт `deploy.sh` запускается, но завершается с ошибкой. Чаще всего `git pull` не может обновиться.
    *   **Диагностика:** Запустите скрипт вручную на сервере и посмотрите на ошибки: `sudo /var/www/razdvavpn_seo/deploy.sh`.
    *   **Решение 1 (Untracked files):** Если ошибка `The following untracked working tree files would be overwritten...`, удалите мешающий файл (`rm имя_файла`), а затем снова запустите скрипт.
    *   **Решение 2 (Missing files):** Если вы удалили файл, а `git pull` говорит `Already up to date` и не восстанавливает его, нужно принудительно сбросить состояние репозитория: `git reset --hard origin/deploy`.

3.  **Ошибка `command not found` при запуске `./deploy.sh`**
    *   **Проблема 1:** Файл не существует (возможно, был удален или не скачался).
    *   **Решение 1:** Восстановите его из Git: `git reset --hard origin/deploy`.
    *   **Проблема 2:** У файла нет прав на выполнение.
    *   **Решение 2:** Выдайте права: `sudo chmod +x deploy.sh`.

4.  **Не добавляется JSON-LD разметка (Schema.org) в итоговый код**
    *   **Проблема:** Компонент `astro-seo` может конфликтовать с другими скриптами или не вставлять `JSON-LD` из своих `props`. Попытки вставить скрипт из дочерней страницы в `<head>` макета через `slot="head"` также могут не работать.
    *   **Решение:** Использовать централизованный подход. Вся генерация `<head>` должна происходить только в основном макете (`Layout.astro`). Дочерние страницы должны передавать данные для своих схем в макет через `props`, а макет уже сам рендерит все скрипты в правильном порядке.