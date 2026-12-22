# Copias de la base de datos

Las cuentas, los perfiles, los monederos y las tablas de rangos están en un solo
archivo del servidor, `trinchera-rangos.sqlite`, fuera de la parte pública de la
web (en la carpeta que contiene `public_html`).

- **Se hace sola una vez al día**, con la primera petición del día
  (`programar_copia` en `api/comun.php`), y se comprueba antes de guardarla.
- **Dónde:** carpeta `trinchera-copias`, junto a la base de datos:
  `trinchera-rangos-AAAA-MM-DD.sqlite`. Se quedan las 14 últimas.
- **Cómo saber que va:** la página del dueño (`panel.html`) dice de cuándo es la
  última y avisa si ha fallado.
- **Lo que no cubre:** están en el mismo servidor. Si se perdiera el servidor
  entero, valen las copias del propio Hostinger; de vez en cuando conviene
  descargar una a tu ordenador. Lleva correos de los jugadores: no la compartas.

## Restaurar una copia

En el administrador de archivos de Hostinger, en la carpeta que contiene
`public_html`:

1. Cambia el nombre de `trinchera-rangos.sqlite` a `estropeada.sqlite` (no la
   borres todavía).
2. Borra `trinchera-rangos.sqlite-wal` y `trinchera-rangos.sqlite-shm`, si
   están. Es importante: con ellos la copia no abriría bien.
3. Entra en `trinchera-copias`, copia (sin mover) la del día que quieras a la
   carpeta de antes y llámala `trinchera-rangos.sqlite`.
4. Si también se ha perdido `trinchera-rangos.sal`, copia el que hay en
   `trinchera-copias`.
5. Abre el juego y entra en tu cuenta. Lo ocurrido después de esa copia se
   pierde; las cuentas, los perfiles y las sesiones de entonces vuelven.

Estos pasos se ensayan en cada batería de pruebas (`tests/panel.test.js`).
