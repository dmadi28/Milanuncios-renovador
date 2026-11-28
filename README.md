# 🔄 Milanuncios - Renovador

Userscript para Tampermonkey que **renueva automáticamente tus anuncios de Milanuncios** desde la página "Mis anuncios", sin tener que abrir el menú de cada uno.

Creado por **David Maestre Díaz**.

> ⚠️ **Aviso importante**
> Este proyecto es independiente y **no está afiliado, respaldado ni patrocinado por Milanuncios**. Automatizar acciones en una web puede ir contra sus términos de uso y podría llevar a que limiten o suspendan tu cuenta. Úsalo bajo tu propia responsabilidad y con moderación. El script no intenta saltarse captchas ni sistemas anti-bot: si aparece uno, se detiene.

---

## ✨ Qué hace

Como Milanuncios sube al principio de la lista los anuncios que renuevas, **los más antiguos siempre se quedan en la última página**. El script aprovecha eso con un ciclo sencillo:

1. Va a la **última página** (la que sea, no hace falta indicarla).
2. Renueva todos los anuncios de esa página: abre el menú de los 3 puntos y pulsa **Renovar**.
3. Si sale el popup de "ya renovado", pulsa **Aceptar** y sigue.
4. Recarga la última página, que ahora tiene los siguientes anuncios más antiguos.
5. Repite hasta que una pasada completa no renueve nada: entonces todo está al día.

Nunca pulsa **Destacar** ni ninguna opción de pago, y no acepta ningún popup que mencione precios, euros o pagos.

## 🧩 Funciones

| Función | Descripción |
|---|---|
| Panel flotante | Se puede arrastrar y plegar. Botones Iniciar, Pausar y Parar |
| Estadísticas en vivo | Renovados, con aviso, sin opción, pasadas, tiempo y anuncios por minuto |
| Registro en vivo | Título de cada anuncio y su resultado (✅ renovado, ℹ️ ya renovado, ➖ sin opción) |
| Velocidad | Lento, Normal, Rápido o Turbo |
| Modo simulación | Cuenta cuántos anuncios se podrían renovar sin renovar ninguno |
| Historial | Últimas 15 ejecuciones con fecha, totales y duración |
| Exportar | Descarga un CSV con el registro o copia un resumen al portapapeles |
| Programación diaria | Lanza el ciclo solo a la hora que elijas |
| Aviso de frecuencia | Pide confirmación si ya completaste una ejecución hace menos de 6 horas |
| Al terminar | Pitido, notificación de escritorio y confeti 🎉 (todo opcional) |
| Pantalla encendida | Evita que el equipo apague la pantalla durante la ejecución |
| Contador en la pestaña | Muestra el número de renovados en el título de la pestaña |
| Atajos de teclado | `Alt+R` iniciar, `Alt+P` pausar/reanudar, `Alt+S` parar |

## 📦 Instalación

### 1. Instala Tampermonkey
Instala la extensión [Tampermonkey](https://www.tampermonkey.net/) en tu navegador (Chrome, Edge, Firefox, Brave...).

### 2. Activa los scripts de usuario (solo Chrome/Edge)
1. Abre `chrome://extensions` (o `edge://extensions`).
2. Entra en **Detalles** de Tampermonkey.
3. Activa **"Permitir scripts de usuario"**. Si no aparece esa opción, activa el **Modo desarrollador** (interruptor arriba a la derecha).

### 3. Instala el script
**Opción A (recomendada):** abre el archivo `.user.js` en bruto (botón **Raw** en GitHub). Tampermonkey detectará el script y te ofrecerá instalarlo. Pulsa **Instalar**.

**Opción B (manual):**
1. Clic en el icono de Tampermonkey > **Crear un nuevo script**.
2. Borra todo el contenido del editor.
3. Copia el contenido del archivo `.user.js` y pégalo.
4. Guarda con **Ctrl + S**.

## 🚀 Uso

1. Inicia sesión en Milanuncios como siempre.
2. Entra en **Mis anuncios** (`https://www.milanuncios.com/mis-anuncios`).
3. Abajo a la derecha verás el panel **🔄 Renovador**. Si no aparece, recarga con F5.
4. Pulsa **Iniciar**.

El script irá solo a la última página, renovará y repetirá el ciclo. Al terminar verás un resumen, por ejemplo:

```
Completo: 640 renovados, 50 con aviso, 12 sin opción (38 pasadas)
```

### Controles

- **Pausar / Reanudar:** detiene el script entre un anuncio y el siguiente. Al reanudar continúa donde iba.
- **Parar:** termina la ejecución y muestra lo que llevaba.
- **Historial:** muestra las últimas ejecuciones.
- **CSV:** descarga el registro de la ejecución actual o la última.
- **Copiar:** copia un resumen al portapapeles.

### Opciones (desplegable "Opciones")

| Opción | Qué hace |
|---|---|
| Velocidad | Lento (600-1500 ms entre anuncios), Normal (300-700), Rápido (100-300, por defecto), Turbo (30-100, más riesgo) |
| Sonido al terminar | Pitido corto cuando acaba |
| Notificación de escritorio | Pide permiso al activarla |
| Mantener pantalla encendida | Usa la API Wake Lock mientras corre |
| Confeti al completar | Animación al terminar con éxito |
| Solo simular | Cuenta anuncios renovables sin renovar ninguno |
| Lanzar a diario a las... | Programación diaria (ver abajo) |

### Programación diaria

Activa **"Lanzar a diario a las"**, elige la hora y deja abierta la pestaña de **Mis anuncios**. A esa hora (con un margen de una hora) el script arranca solo, una vez al día.

Limitaciones: la pestaña debe seguir abierta y el navegador no debe suspenderla (por ejemplo con el modo "Memory Saver" de Chrome).

## 🛡️ Recomendaciones de uso

- **Una vez al día es suficiente.** Renovar con más frecuencia no aporta nada y aumenta el riesgo.
- **Empieza con "Solo simular"** para comprobar que el script ve tus anuncios correctamente.
- **Evita Turbo** salvo que tengas pocos anuncios. Cuanto más rápido, más fácil es que Milanuncios detecte actividad inusual.
- Si aparece un **captcha** o un aviso raro, el script se detiene. Resuélvelo a mano y espera un buen rato antes de volver a lanzarlo.

## 🔒 Privacidad

- El script **no envía datos a ningún servidor** ni hace peticiones externas.
- Solo guarda en tu navegador (`localStorage` y `sessionStorage`) tus opciones, el historial de ejecuciones y el estado temporal para continuar tras una recarga.
- No lee ni almacena tu contraseña.

## 🧯 Solución de problemas

**Pulso Iniciar y no hace nada / dice "0 renovados"**
Puede que los anuncios ya estén renovados, o que Milanuncios haya cambiado su diseño. Prueba el modo **Solo simular** y mira el registro del panel.

**"No pude llegar a la última página"**
No ha encontrado la paginación. Abre las herramientas de desarrollo (`F12` > pestaña **Console**) y ejecuta esto, luego abre un issue con el resultado y la URL de una página intermedia:

```js
[...document.querySelectorAll('nav, [class*="agination"]')].map(e=>e.outerHTML.slice(0,600))
```

**El script no detecta el botón de renovar**
Milanuncios puede haber cambiado los nombres de clase. Con el menú de 3 puntos de un anuncio abierto, ejecuta en la consola:

```js
[...document.querySelectorAll('*')].filter(e=>/renovar/i.test(e.textContent)&&e.children.length<3).map(e=>e.tagName+' | '+e.outerHTML.slice(0,400))
```

y abre un issue con el resultado. Los selectores están al principio del script (`SEL_TRIGGER` y `SEL_RENOVAR`).

**Se queda en la última página con anuncios que nunca se renuevan**
Si toda la última página son anuncios sin opción de renovar (pausados, caducados...), el ciclo se detiene aunque queden pendientes en páginas anteriores. Gestiona o elimina esos anuncios y vuelve a lanzar el script.

**Aparecen dos paneles**
Tienes dos versiones del script activas en Tampermonkey. Desactiva o borra la antigua.

## ⚙️ Cómo funciona (técnico)

- Detecta el botón de los 3 puntos de cada anuncio (`button.ma-AdCardV2-complexButtonTrigger`), lo abre y pulsa el botón de renovar del menú (`button.ma-AdCardV2-complexButton--renew`).
- Cierra los popups de aviso con un botón "Aceptar" siempre que no mencionen pagos.
- Detecta la última página leyendo la paginación (número más alto y ausencia de botón "siguiente").
- Tras cada pasada recarga la página y reanuda automáticamente gracias a una marca temporal en `sessionStorage`.
- Se detiene si detecta un captcha o si una pasada completa no renueva nada.

## 🤝 Contribuir

¿Has encontrado un fallo o Milanuncios ha cambiado algo? Abre un **issue** con el máximo detalle (navegador, versión del script, qué ves en el panel y, si puedes, el resultado de los comandos de la sección de solución de problemas). Las *pull requests* son bienvenidas.

## 📄 Licencia

Distribuido bajo licencia MIT. Consulta el archivo `LICENSE`.

---

Hecho por **David Maestre Díaz**.
