INSERT INTO rooms(id,floor,opens,closes)
SELECT n::text,3,480,1320 FROM generate_series(301,308) n;
INSERT INTO occupancies(room_id,title,start_min,end_min,kind) VALUES
 ('301','数据结构',880,1020,'course'),
 ('302','教学研讨',780,1010,'course'),
 ('303','软件工程实验',900,1000,'course'),
 ('304','工程实践',810,1020,'course'),
 ('305','数据库原理',990,1080,'course'),
 ('306','毕业设计指导',800,980,'course'),
 ('307','计算机网络',920,1010,'course'),
 ('308','程序设计',780,900,'course'),
 ('308','离散数学',1020,1110,'course');
