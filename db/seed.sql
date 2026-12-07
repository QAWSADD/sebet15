INSERT INTO users VALUES
 (1,'Айгерим','buyer'),(2,'Данияр','buyer'),(3,'Айша','buyer'),
 (4,'Арман','buyer'),(5,'Дана','buyer'),(6,'Мадина','picker'),
 (7,'Ержан','picker'),(8,'Алихан','courier'),(9,'Рауан','courier');
INSERT INTO addresses VALUES
 (1,1,'Учебный адрес · дом 15'),(2,2,'Учебный адрес · дом 21'),
 (3,3,'Учебный адрес · дом 8'),(4,4,'Учебный адрес · дом 37'),(5,5,'Учебный адрес · дом 42');
INSERT INTO categories VALUES
 (1,'Фрукты'),(2,'Молочные продукты'),(3,'Выпечка'),(4,'Бакалея'),(5,'Овощи');
INSERT INTO products VALUES
 (1,1,'Зелёные яблоки','500 г',520,'apple'),(2,1,'Красные яблоки','500 г',590,'apple-red'),
 (3,2,'Кефир 2,5%','500 мл',690,'kefir'),(4,2,'Кефир 1%','500 мл',740,'kefir'),
 (5,3,'Пшеничный хлеб','400 г',550,'bread'),(6,3,'Ржаной хлеб','400 г',630,'bread'),
 (7,4,'Рис круглозёрный','500 г',670,'rice'),(8,4,'Рис длиннозёрный','500 г',730,'rice'),
 (9,5,'Томаты розовые','500 г',820,'tomato'),(10,5,'Томаты сливовидные','500 г',790,'tomato');
INSERT INTO inventory VALUES (1,12),(2,8),(3,10),(4,9),(5,14),(6,11),(7,18),(8,16),(9,7),(10,13);
INSERT INTO orders (id,address_id,picker_id,courier_id,status,created_at) VALUES
 (101,2,7,9,'delivered','2026-01-20T08:00:00Z'),
 (102,3,7,9,'delivered','2026-01-20T09:00:00Z'),
 (103,4,7,9,'delivered','2026-01-20T10:00:00Z'),
 (104,5,7,9,'en_route','2026-01-20T11:00:00Z'),
 (105,2,7,9,'waiting','2026-01-20T12:00:00Z');
INSERT INTO order_lines VALUES
 (1,101,1,520,2,'replaced'),(2,101,5,550,1,'reserved'),
 (3,102,3,690,1,'replaced'),(4,102,1,520,1,'reserved'),
 (5,103,7,670,1,'removed'),(6,103,9,820,1,'reserved'),
 (7,104,5,550,1,'replaced'),(8,104,2,590,1,'reserved'),
 (9,105,9,820,1,'missing');
INSERT INTO replacement_offers (id,line_id,substitute_id,price_kzt,status) VALUES
 (1,1,2,590,'accepted'),(2,3,4,740,'accepted'),(3,5,8,730,'rejected'),
 (4,7,6,630,'accepted'),(5,9,10,790,'pending');
INSERT INTO delivery_positions (order_id,step) VALUES
 (101,0),(101,3),(102,0),(102,3),(103,0),(103,3),(104,0),(104,1);
INSERT INTO order_events (order_id,actor_id,action) VALUES
 (101,2,'created'),(101,7,'replacement_offered'),(101,2,'replacement_accepted'),
 (101,9,'delivered'),(102,9,'delivered'),(103,4,'created'),
 (103,9,'delivered'),(104,9,'en_route'),(105,2,'created'),(105,7,'replacement_offered');
