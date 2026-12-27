-- Runs once, the first time the database volume is created.
-- A separate database for pytest, so tests never touch your dev data.
CREATE DATABASE jobbridge_test;
