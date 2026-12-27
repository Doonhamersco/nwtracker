UPDATE `film_logs` SET `rating` = ROUND(`rating` * 2) WHERE `rating` IS NOT NULL AND `rating` <= 5;
