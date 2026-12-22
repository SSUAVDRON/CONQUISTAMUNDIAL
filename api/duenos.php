<?php
// Quién puede abrir la página del dueño (panel.html): los códigos de sus
// cuentas. El código lo enseña la propia página a quien entra sin permiso, y
// sale de la sal del servidor: no dice de quién es ni sirve para entrar sin la
// sesión de esa cuenta. No se sirve solo (api/.htaccess lo bloquea).
declare(strict_types=1);

const DUENOS = [];
