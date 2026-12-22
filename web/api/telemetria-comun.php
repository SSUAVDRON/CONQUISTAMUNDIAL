<?php
// Las tablas de las estadísticas anónimas: las escribe telemetria.php y las
// lee panel.php. No se sirve solo (api/.htaccess lo bloquea).
declare(strict_types=1);

// Los fallos se borran a los tres meses (los recuentos por día, no: no son de nadie)
const FALLOS_VIDA_DIAS = 90;

function preparar_telemetria(PDO $pdo): void {
    $charset = es_mysql($pdo) ? ' DEFAULT CHARSET=utf8mb4' : '';
    $pdo->exec("CREATE TABLE IF NOT EXISTS telemetria (
        dia CHAR(10) NOT NULL,
        evento VARCHAR(24) NOT NULL,
        valor VARCHAR(24) NOT NULL,
        n BIGINT NOT NULL,
        PRIMARY KEY (dia, evento, valor)
    )$charset");
    $pdo->exec("CREATE TABLE IF NOT EXISTS fallos (
        dia CHAR(10) NOT NULL,
        huella CHAR(32) NOT NULL,
        version VARCHAR(24) NOT NULL,
        donde VARCHAR(40) NOT NULL,
        mensaje VARCHAR(200) NOT NULL,
        sitio VARCHAR(80) NOT NULL,
        nav VARCHAR(24) NOT NULL,
        n BIGINT NOT NULL,
        PRIMARY KEY (dia, huella)
    )$charset");
}
