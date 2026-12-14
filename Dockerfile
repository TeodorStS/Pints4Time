FROM nginx:1.27-alpine

COPY index.html style.css app.js timer.js pour.js tilt.js drinks.js favicon.svg /usr/share/nginx/html/

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1/ || exit 1
