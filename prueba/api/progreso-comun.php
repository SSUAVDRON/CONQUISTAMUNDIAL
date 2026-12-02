<?php
// Piezas de la cartera de la cuenta (monedas, movimientos y objetos): las
// tablas y lo que hay que borrar al cerrar una cuenta. Lo usan progreso.php y
// cuentas.php. No se sirve solo (api/.htaccess).
declare(strict_types=1);

/** Tablas de la cartera (se crean la primera vez). */
function preparar_progreso(PDO $pdo): void {
    $mysql = es_mysql($pdo);
    $id = $mysql ? 'BIGINT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $cs = $mysql ? ' DEFAULT CHARSET=utf8mb4' : '';
    // El saldo nunca baja de 0: lo asegura el UPDATE condicional de cada
    // compra; el CHECK es otra red debajo (MySQL lo cumple desde la 8.0.16 y
    // MariaDB desde la 10.2; las anteriores lo aceptan y no hacen nada)
    $pdo->exec("CREATE TABLE IF NOT EXISTS carteras (
        cuenta_id BIGINT PRIMARY KEY,
        saldo INT NOT NULL DEFAULT 0,
        migrado INT NOT NULL DEFAULT 0,
        cofre_suministros BIGINT NOT NULL DEFAULT 0,
        actualizado BIGINT,
        CHECK (saldo >= 0)
    )$cs");
    // `ref` es la clave de cada reclamación o compra: la misma dos veces no
    // cuenta dos veces. importe: + lo que entra, − lo que sale. creado en ms.
    $pdo->exec("CREATE TABLE IF NOT EXISTS movimientos (
        id $id,
        cuenta_id BIGINT NOT NULL,
        importe INT NOT NULL,
        motivo VARCHAR(80) NOT NULL,
        ref VARCHAR(120) NOT NULL,
        objeto VARCHAR(80) NULL,
        creado BIGINT NOT NULL,
        UNIQUE (cuenta_id, ref)" . ($mysql ? ', INDEX movimientos_cuenta (cuenta_id, id)' : '') . "
    )$cs");
    $pdo->exec("CREATE TABLE IF NOT EXISTS inventario (
        cuenta_id BIGINT NOT NULL,
        objeto VARCHAR(80) NOT NULL,
        origen VARCHAR(20) NOT NULL,
        creado BIGINT NOT NULL,
        PRIMARY KEY (cuenta_id, objeto)
    )$cs");
    if (!$mysql) $pdo->exec('CREATE INDEX IF NOT EXISTS movimientos_cuenta ON movimientos (cuenta_id, id)');
}

/** Al borrar una cuenta: fuera su cartera, sus movimientos y sus objetos. */
function borrar_progreso(PDO $pdo, int $cuentaId): void {
    foreach (['carteras', 'movimientos', 'inventario'] as $tabla) {
        $pdo->prepare("DELETE FROM $tabla WHERE cuenta_id = ?")->execute([$cuentaId]);
    }
}
