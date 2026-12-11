# SUPER NOVA — Запуск через GitHub Pages

Приложение полностью работает на стороне браузера (React + Vite + Firebase Auth & Firestore + WebRTC), поэтому может бесплатно хоститься прямо на **GitHub Pages** без отдельного Node-сервера.

## Как запустить на GitHub

1. Загрузите репозиторий на GitHub (в ветку `main` или `master`).
2. В репозитории откройте **Settings → Pages** и в разделе **Build and deployment → Source** выберите **GitHub Actions**.
3. После пуша workflow `.github/workflows/deploy.yml` автоматически соберёт проект (`npm run lint && npm run build`) и опубликует его по адресу `https://<ваш-логин>.github.io/<имя-репозитория>/`.
4. **Важно для входа через Google:** откройте [Firebase Console](https://console.firebase.google.com/project/responsible-grail-lg33w/authentication/settings) → **Authentication → Settings → Authorized domains** и добавьте домен `<ваш-логин>.github.io`. Без этого Google-авторизация выдаст ошибку `auth/unauthorized-domain`.

## Локальный запуск

```bash
npm install
npm run dev
```
