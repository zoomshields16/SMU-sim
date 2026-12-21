-- Tests get their own database so they never touch development data.
CREATE DATABASE smusim_test;
GRANT ALL PRIVILEGES ON smusim_test.* TO 'smusim'@'%';
