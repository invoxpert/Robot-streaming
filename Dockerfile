# Usamos la imagen oficial de Puppeteer que ya trae Chrome y Node listos
FROM ghcr.io/puppeteer/puppeteer:21.9.0

# Configuramos variables para que sepa dónde está Chrome
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/google-chrome-stable

WORKDIR /usr/src/app

# Copiamos los archivos del proyecto
COPY package*.json ./

# Instalamos las dependencias (Como ya tenemos Chrome, esto es rapidísimo)
RUN npm ci

# Copiamos el resto del código
COPY . .

# Comando para iniciar el robot
CMD [ "node", "index.js" ]