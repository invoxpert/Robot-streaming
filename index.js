const express = require('express');
const puppeteer = require('puppeteer');
const bodyParser = require('body-parser');
const app = express();

const PORT = process.env.PORT || 3000; 

app.use(bodyParser.json());

// ==========================================
// ⚙️ CONFIGURACIÓN DE TU CUENTA
// ==========================================
const BASE_URL = 'https://prolivestreaming2.com';
const MY_USER = 'dimare500';      // <--- ¡PONLO AQUÍ!
const MY_PASS = 'jakbEh-gytfad-fydje4';  // <--- ¡PONLA AQUÍ!

// ==========================================
// 🧠 LÓGICA MAESTRA DE COMPRA
// ==========================================
async function comprarProducto(urlProducto) {
    console.log("🤖 [BOT] Iniciando proceso de compra...");
    
    // Lanzamos navegador (headless: "new" para que sea rápido en producción, false para ver)
    const browser = await puppeteer.launch({ 
        headless: "new", 
        args: [
            '--no-sandbox', 
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage', // ⚠️ VITAL para que no se toteé la memoria en Render
            '--single-process', 
            '--no-zygote'
        ], 
    
    const page = await browser.newPage();

    try {
        // --- 1. LOGIN (Si es necesario) ---
        console.log("🔑 [1/5] Verificando sesión...");
        await page.goto(`${BASE_URL}/my-account/`, { waitUntil: 'networkidle2' });

        const necesitoLogin = await page.$('input[name*="username"]');
        if (necesitoLogin) {
            console.log("   ... Logueando ...");
            await page.type('input[name*="username"]', MY_USER);
            await page.type('input[name*="password"]', MY_PASS);
            await page.keyboard.press('Enter');
            await page.waitForNavigation();
        } else {
            console.log("   ... Ya estabas logueado.");
        }

        // --- 2. LIMPIAR CARRITO (Opcional pero recomendado) ---
        // Para evitar comprar cosas viejas que se quedaron ahí
        await page.goto(`${BASE_URL}/cart/`, { waitUntil: 'domcontentloaded' });
        // Si hay botón de vaciar carrito, pulsarlo (lógica simplificada: asumimos carrito limpio o ignoramos)

        // --- 3. AÑADIR PRODUCTO ---
        console.log(`🛒 [2/5] Buscando producto...`);
        await page.goto(urlProducto, { waitUntil: 'domcontentloaded' });

        const btnAgregar = 'button[name="add-to-cart"]';
        try {
            await page.waitForSelector(btnAgregar, { timeout: 5000 });
        } catch (e) {
            throw new Error("❌ SIN STOCK: No se encontró el botón de compra.");
        }
        
        await page.click(btnAgregar);
        console.log("   ... Producto añadido.");
        await new Promise(r => setTimeout(r, 1500)); // Espera técnica

        // --- 4. CHECKOUT Y PAGO ---
        console.log("💳 [3/5] Pasando por caja...");
        await page.goto(`${BASE_URL}/checkout/`, { waitUntil: 'networkidle2' });

        // A) Seleccionar Billetera (Wallet)
        // Buscamos el input radio button asociado al label que me pasaste
        const selectorWallet = '#payment_method_wallet'; 
        
        // Esperamos que carguen los métodos de pago
        await page.waitForSelector(selectorWallet, { visible: true });
        
        // Hacemos click (A veces WooCommerce tapa el click, usamos evaluate para forzarlo)
        await page.evaluate((sel) => {
            document.querySelector(sel).click();
        }, selectorWallet);
        
        console.log("   ... Método 'Billetera' seleccionado.");

        // B) Esperar a que WooCommerce termine de pensar (el spinner de carga)
        // WooCommerce pone una clase 'blockUI' cuando carga. Esperamos que desaparezca.
        try {
            await page.waitForSelector('.blockUI', { hidden: true, timeout: 5000 });
        } catch(e) { /* Ignoramos si no apareció spinner */ }

        // C) DAR CLIC EN "REALIZAR PEDIDO"
        console.log("🚀 [4/5] ¡Confirmando compra!");
        const btnPagar = '#place_order';
        await page.waitForSelector(btnPagar, { visible: true });
        
        // Hacemos click y esperamos navegación
        await Promise.all([
            page.click(btnPagar),
            page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 60000 }) // Esperamos hasta 60s
        ]);

        // --- 5. RESULTADO Y EXTRACCIÓN MEJORADA ---
        console.log("🎁 [5/5] Pedido finalizado. Extrayendo credenciales...");

        // Verificamos si hay error
        const hayError = await page.$('.woocommerce-error');
        if (hayError) {
            const textoError = await page.$eval('.woocommerce-error', el => el.innerText);
            throw new Error(`❌ Error de WooCommerce: ${textoError}`);
        }

        // 1. Obtenemos todo el texto sucio
        const textoOrden = await page.$eval('.woocommerce-order', el => el.innerText);
        
        // 2. LIMPIEZA INTELIGENTE: Buscamos la línea que tiene un "@" (Email)
        // Separamos el texto por líneas
        const lineas = textoOrden.split('\n');
        let credencialesLimpias = "No se detectaron credenciales automáticas. Revisar texto completo.";
        
        // Buscamos la línea que parece una cuenta (tiene un @ y un espacio)
        const lineaCuenta = lineas.find(linea => linea.includes('@') && linea.includes(' '));
        
        if (lineaCuenta) {
            // Quitamos la parte de "Válido hasta..." que suele venir pegada con un tabulador (\t)
            credencialesLimpias = lineaCuenta.split('\t')[0]; 
        }

        console.log("✨ CREDENCIALES ENCONTRADAS: " + credencialesLimpias);
        
        await browser.close();
        
        return { 
            success: true, 
            credenciales: credencialesLimpias, // <--- Aquí va solo el usuario y pass
            texto_completo: textoOrden,        // <--- Guardamos todo por si acaso
            mensaje: "Compra exitosa"
        };

    } catch (error) {
        console.error("❌ FALLO:", error.message);
        await browser.close();
        return { success: false, error: error.message };
    }
}

// ==========================================
// 🌐 ESCUCHANDO PEDIDOS
// ==========================================
app.post('/comprar', async (req, res) => {
    // Recibimos la URL desde Hostinger
    const { url_producto } = req.body; 
    
    if (!url_producto) {
        return res.status(400).json({ success: false, error: "Falta url_producto" });
    }

    const resultado = await comprarProducto(url_producto);
    res.json(resultado);
});

// Ruta de prueba rápida (GET)
app.get('/test-manual', async (req, res) => {
    // URL DE PRUEBA (Netflix o lo que quieras probar)
    const url = 'https://prolivestreaming2.com/product/netflix-pantalla-33-dias%e2%ad%90/'; 
    const resultado = await comprarProducto(url);
    res.json(resultado);
});


// --- SINCRONIZACIÓN MASIVA ---
app.post('/sincronizar-masivo', async (req, res) => {
    const { lista_productos } = req.body; // Recibimos un Array: [{id: 1, url: '...'}, {id: 2, url: '...'}]
    
    // TUS DATOS
    const USUARIO_PROVEEDOR = "dimare500"; 
    const PASSWORD_PROVEEDOR = "jakbEh-gytfad-fydje4";
    // SELECTORES (Los que me diste)
    const SEL_USER = 'input[name="username-1961"]';
    const SEL_PASS = 'input[name="user_password-1961"]';

    console.log(`📦 [MASIVO] Iniciando revisión de ${lista_productos.length} productos...`);

    const browser = await puppeteer.launch({ 
        headless: "new", // "new" es la forma moderna de decir true (oculto)
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
    
    const page = await browser.newPage();
    const resultados = []; // Aquí guardaremos qué pasó con cada uno

    try {
        // 1. LOGIN (UNA SOLA VEZ)
        console.log("   🔑 Iniciando sesión...");
        await page.goto('https://prolivestreaming2.com/my-account/', { waitUntil: 'domcontentloaded' });

        await page.waitForSelector(SEL_USER, { visible: true });
        
        // Escritura RÁPIDA (Sin delay)
        await page.type(SEL_USER, USUARIO_PROVEEDOR);
        await page.type(SEL_PASS, PASSWORD_PROVEEDOR);
        
        await page.keyboard.press('Enter');
        
        // Esperamos 4 segundos a que cargue el dashboard (Tu ajuste de tiempo)
        await new Promise(r => setTimeout(r, 4000));

        console.log("   ✅ Login hecho. Empezando ronda de productos...");

        // 2. BUCLE: IR PRODUCTO POR PRODUCTO
        for (const prod of lista_productos) {
            console.log(`   🔎 Revisando ID ${prod.id}: ${prod.url}`);
            
            try {
                await page.goto(prod.url, { waitUntil: 'domcontentloaded' });

                // Lógica de detección rápida
                const btnAgregar = await page.$('.single_add_to_cart_button');
                const etiquetaAgotado = await page.$('.out-of-stock');
                
                let enStock = false;
                
                if (btnAgregar) {
                    // Verificamos si está deshabilitado
                    const isDisabled = await page.$eval('.single_add_to_cart_button', b => b.disabled || b.classList.contains('disabled'));
                    enStock = !isDisabled;
                } else if (etiquetaAgotado) {
                    enStock = false;
                }

                console.log(`      Resultado: ${enStock ? '✅ DISPONIBLE' : '⛔ AGOTADO'}`);
                
                // Guardamos el resultado
                resultados.push({ id: prod.id, en_stock: enStock, error: false });

            } catch (e) {
                console.error(`      ❌ Error en este producto: ${e.message}`);
                resultados.push({ id: prod.id, en_stock: false, error: true });
            }
        }

        console.log("🏁 Ronda terminada. Cerrando.");
        await browser.close();
        
        // Devolvemos la lista completa de resultados al Admin
        res.json({ success: true, datos: resultados });

    } catch (error) {
        console.error("❌ Error Fatal:", error);
        await browser.close();
        res.json({ success: false, error: error.message });
    }
});

app.listen(3000, () => {
    console.log('✅ ROBOT LISTO EN PUERTO 3000');
    console.log('👉 Para probar: http://localhost:3000/test-manual');
});


app.post('/verificar-stock', async (req, res) => {
    // Aquí programarías Puppeteer para entrar a los 3 links y ver si dice "Out of stock"
    // Por ahora, para no complicar el código hoy, devolvemos simulación:
    res.json({ success: true, mensaje: "Stock sincronizado (Simulado)" });

});
