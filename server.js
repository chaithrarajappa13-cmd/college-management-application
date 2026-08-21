const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 5000;
const SESSION_TTL = 1000 * 60 * 60 * 8;
const sessions = new Map();
const db = new sqlite3.Database(path.join(__dirname, 'database.db'));

app.use(cors({ origin: true, credentials: true }));
app.use(bodyParser.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(__dirname));

const run = (sql, params = []) => new Promise((resolve, reject) => db.run(sql, params, function (error) { error ? reject(error) : resolve({ id: this.lastID, changes: this.changes }); }));
const get = (sql, params = []) => new Promise((resolve, reject) => db.get(sql, params, (error, row) => error ? reject(error) : resolve(row)));
const all = (sql, params = []) => new Promise((resolve, reject) => db.all(sql, params, (error, rows) => error ? reject(error) : resolve(rows)));
const hash = password => bcrypt.hashSync(password, 10);

function sessionCookie(res, user) {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { ...user, expires: Date.now() + SESSION_TTL });
  res.setHeader('Set-Cookie', `scm_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL / 1000}`);
}

function currentSession(req) {
  const cookies = (req.headers.cookie || '').split(';').reduce((map, item) => {
    const [key, value] = item.trim().split('=');
    if (key) map[key] = value;
    return map;
  }, {});
  const session = sessions.get(cookies.scm_session);
  if (!session || session.expires < Date.now()) return null;
  return session;
}

function requireAuth(req, res, next) {
  const session = currentSession(req);
  if (!session) return res.status(401).json({ message: 'Please log in to continue.' });
  req.user = session;
  next();
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ message: 'Administrator access is required.' });
  next();
}

function safeStudent(student) {
  if (!student) return null;
  const { password, ...profile } = student;
  return profile;
}

async function initializeDatabase() {
  await run('PRAGMA foreign_keys = ON');
  const existingStudentsTable = await all('PRAGMA table_info(students)');
  if (existingStudentsTable.length && !existingStudentsTable.some(column => column.name === 'student_id')) {
    for (const table of ['notifications', 'fees', 'attendance', 'grades', 'enrollments', 'courses', 'students']) await run(`DROP TABLE IF EXISTS ${table}`);
  }
  await run(`CREATE TABLE IF NOT EXISTS students (student_id INTEGER PRIMARY KEY AUTOINCREMENT, register_number TEXT UNIQUE NOT NULL, name TEXT NOT NULL, department TEXT NOT NULL, year INTEGER NOT NULL, semester INTEGER NOT NULL, section TEXT NOT NULL, email TEXT UNIQUE NOT NULL, phone TEXT, password TEXT NOT NULL, profile_photo TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`);
  await run(`CREATE TABLE IF NOT EXISTS admins (admin_id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password TEXT NOT NULL)`);
  await run(`CREATE TABLE IF NOT EXISTS subjects (subject_id INTEGER PRIMARY KEY AUTOINCREMENT, subject_name TEXT NOT NULL, code TEXT, department TEXT NOT NULL, semester INTEGER NOT NULL)`);
  await run(`CREATE TABLE IF NOT EXISTS attendance (attendance_id INTEGER PRIMARY KEY AUTOINCREMENT, student_id INTEGER NOT NULL, subject_id INTEGER NOT NULL, attended_classes INTEGER NOT NULL, total_classes INTEGER NOT NULL, FOREIGN KEY(student_id) REFERENCES students(student_id) ON DELETE CASCADE, FOREIGN KEY(subject_id) REFERENCES subjects(subject_id) ON DELETE CASCADE, UNIQUE(student_id, subject_id))`);
  await run(`CREATE TABLE IF NOT EXISTS internal_marks (mark_id INTEGER PRIMARY KEY AUTOINCREMENT, student_id INTEGER NOT NULL, subject_id INTEGER NOT NULL, test1 REAL NOT NULL, test2 REAL NOT NULL, assignment REAL NOT NULL, FOREIGN KEY(student_id) REFERENCES students(student_id) ON DELETE CASCADE, FOREIGN KEY(subject_id) REFERENCES subjects(subject_id) ON DELETE CASCADE, UNIQUE(student_id, subject_id))`);
  await run(`CREATE TABLE IF NOT EXISTS faculty (faculty_id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, department TEXT NOT NULL, subject TEXT NOT NULL, email TEXT, contact TEXT, profile_photo TEXT)`);
  await run(`CREATE TABLE IF NOT EXISTS timetable (timetable_id INTEGER PRIMARY KEY AUTOINCREMENT, department TEXT NOT NULL, semester INTEGER NOT NULL, section TEXT NOT NULL, day TEXT NOT NULL, time TEXT NOT NULL, subject TEXT NOT NULL, classroom TEXT, faculty_id INTEGER, FOREIGN KEY(faculty_id) REFERENCES faculty(faculty_id) ON DELETE SET NULL)`);
  await run(`CREATE TABLE IF NOT EXISTS notices (notice_id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL, date TEXT NOT NULL, priority INTEGER DEFAULT 0)`);
  await run(`CREATE TABLE IF NOT EXISTS study_materials (material_id INTEGER PRIMARY KEY AUTOINCREMENT, department TEXT NOT NULL, semester INTEGER NOT NULL, subject TEXT NOT NULL, unit TEXT NOT NULL, title TEXT NOT NULL, file TEXT, material_type TEXT NOT NULL, upload_date TEXT DEFAULT CURRENT_DATE)`);
  await run(`CREATE TABLE IF NOT EXISTS notifications (notification_id INTEGER PRIMARY KEY AUTOINCREMENT, student_id INTEGER NOT NULL, title TEXT NOT NULL, message TEXT NOT NULL, date TEXT DEFAULT CURRENT_TIMESTAMP, read_status INTEGER DEFAULT 0, FOREIGN KEY(student_id) REFERENCES students(student_id) ON DELETE CASCADE)`);
  await run(`CREATE TABLE IF NOT EXISTS academic_calendar (calendar_id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT, date TEXT NOT NULL, event_type TEXT NOT NULL)`);

  const admin = await get('SELECT admin_id FROM admins WHERE username = ?', ['admin']);
  if (!admin) await run('INSERT INTO admins (username, name, password) VALUES (?, ?, ?)', ['admin', 'Academic Office', hash('admin123')]);
  const count = await get('SELECT COUNT(*) AS count FROM students');
  if (count.count) {
    const materialCount = await get('SELECT COUNT(*) AS count FROM study_materials');
    if (!materialCount.count) {
      const materials = [['CSE',5,'Database Systems','Unit 1','Relational Model Notes','notes'],['CSE',5,'Database Systems','Unit 2','Normalization Question Paper','question-paper'],['CSE',5,'Artificial Intelligence','Unit 1','Search Algorithms PPT','ppt'],['CSE',5,'Computer Networks','Unit 3','Transport Layer Important Questions','important-questions']];
      for (const material of materials) await run('INSERT INTO study_materials (department,semester,subject,unit,title,material_type) VALUES (?,?,?,?,?,?)', material);
    }
    return;
  }

  const students = [
    ['23CSE001', 'Ananya Rao', 'CSE', 3, 5, 'A', 'ananya.rao@smartcollege.edu', '+91 98765 12001', hash('student123'), 'https://i.pravatar.cc/160?img=47'],
    ['23CSE002', 'Rohan Mehta', 'CSE', 3, 5, 'A', 'rohan.mehta@smartcollege.edu', '+91 98765 12002', hash('student123'), 'https://i.pravatar.cc/160?img=12']
  ];
  for (const student of students) await run('INSERT INTO students (register_number,name,department,year,semester,section,email,phone,password,profile_photo) VALUES (?,?,?,?,?,?,?,?,?,?)', student);
  const subjects = [['Database Systems', 'CS501', 'CSE', 5], ['Artificial Intelligence', 'CS502', 'CSE', 5], ['Computer Networks', 'CS503', 'CSE', 5], ['Python Programming', 'CS504', 'CSE', 5], ['Web Technology Lab', 'CS505', 'CSE', 5]];
  for (const subject of subjects) await run('INSERT INTO subjects (subject_name,code,department,semester) VALUES (?,?,?,?)', subject);
  const faculty = [['Dr. Meera Nair', 'CSE', 'Database Systems', 'meera.nair@smartcollege.edu', 'Room 302 - Ext 214'], ['Prof. Arjun Iyer', 'CSE', 'Artificial Intelligence', 'arjun.iyer@smartcollege.edu', 'Room 304 - Ext 216'], ['Dr. Kavya Menon', 'CSE', 'Computer Networks', 'kavya.menon@smartcollege.edu', 'Room 307 - Ext 219']];
  for (let i = 0; i < faculty.length; i++) await run('INSERT INTO faculty (name,department,subject,email,contact,profile_photo) VALUES (?,?,?,?,?,?)', [...faculty[i], `https://i.pravatar.cc/100?img=${20 + i}`]);
  const ids = await all('SELECT student_id FROM students ORDER BY student_id');
  const subjectIds = await all('SELECT subject_id FROM subjects ORDER BY subject_id');
  const attendance = [[38,42],[35,40],[32,40],[41,45],[28,30]];
  const marksA = [[18,17,9],[17,18,8],[16,15,9],[19,18,10],[18,19,9]];
  const marksB = [[15,16,8],[18,16,9],[14,17,8],[16,17,9],[15,18,8]];
  for (let index = 0; index < ids.length; index++) for (let i = 0; i < subjectIds.length; i++) {
    const data = index === 0 ? attendance[i] : [attendance[i][0] - 3, attendance[i][1]];
    const marks = index === 0 ? marksA[i] : marksB[i];
    await run('INSERT INTO attendance (student_id,subject_id,attended_classes,total_classes) VALUES (?,?,?,?)', [ids[index].student_id, subjectIds[i].subject_id, ...data]);
    await run('INSERT INTO internal_marks (student_id,subject_id,test1,test2,assignment) VALUES (?,?,?,?,?)', [ids[index].student_id, subjectIds[i].subject_id, ...marks]);
  }
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  const slots = [['09:00 - 10:00','Database Systems','LH-204'],['10:00 - 11:00','Artificial Intelligence','LH-204'],['11:15 - 12:15','Computer Networks','LH-204'],['13:15 - 14:15','Python Programming','LH-204'],['14:15 - 15:15','Web Technology Lab','LAB-3']];
  for (const day of days) for (const slot of slots) await run('INSERT INTO timetable (department,semester,section,day,time,subject,classroom) VALUES (?,?,?,?,?,?,?)', ['CSE',5,'A',day,...slot]);
  const notices = [['Internal Assessment 2', 'Internal Assessment 2 starts from September 10. Check the timetable for your slot.', 'Internal Exams', '2026-08-18', 1], ['Engineering Expo 2026', 'Register your project for the annual innovation showcase before Friday.', 'Events', '2026-08-16', 0], ['Placement readiness workshop', 'A resume and interview workshop will be held in Seminar Hall 1.', 'Workshops', '2026-08-12', 0]];
  for (const notice of notices) await run('INSERT INTO notices (title,description,category,date,priority) VALUES (?,?,?,?,?)', notice);
  const materials = [['CSE',5,'Database Systems','Unit 1','Relational Model Notes','notes'],['CSE',5,'Database Systems','Unit 2','Normalization Question Paper','question-paper'],['CSE',5,'Artificial Intelligence','Unit 1','Search Algorithms PPT','ppt'],['CSE',5,'Computer Networks','Unit 3','Transport Layer Important Questions','important-questions']];
  for (const material of materials) await run('INSERT INTO study_materials (department,semester,subject,unit,title,material_type) VALUES (?,?,?,?,?,?)', material);
  for (const student of ids) { await run('INSERT INTO notifications (student_id,title,message,read_status) VALUES (?,?,?,?)', [student.student_id, 'Welcome to Smart College', 'Your personalized academic dashboard is ready to review.', 0]); await run('INSERT INTO notifications (student_id,title,message,read_status) VALUES (?,?,?,?)', [student.student_id, 'Internal Assessment 2', 'Internal Assessment 2 begins September 10.', student.student_id === ids[0].student_id ? 0 : 1]); }
  const events = [['Internal Assessment 2','Second internal examinations','2026-09-10','exam'],['Independence Day','College holiday','2026-08-15','holiday'],['Engineering Expo 2026','Innovation showcase','2026-09-25','event'],['Assignment deadline','DBMS Unit 2 assignment due','2026-08-28','deadline']];
  for (const event of events) await run('INSERT INTO academic_calendar (title,description,date,event_type) VALUES (?,?,?,?)', event);
  console.log('Seeded Smart College sample data');
}

const studentQuery = `SELECT s.*, COALESCE((SELECT ROUND(AVG(a.attended_classes * 100.0 / a.total_classes), 1) FROM attendance a WHERE a.student_id=s.student_id), 0) AS attendance, COALESCE((SELECT ROUND(AVG((m.test1+m.test2+m.assignment) * 100.0 / 50), 1) FROM internal_marks m WHERE m.student_id=s.student_id), 0) AS average_marks FROM students s WHERE s.student_id = ?`;

app.post('/api/auth/student-login', async (req, res) => { try { const { register_number, password } = req.body; if (!register_number || !password) return res.status(400).json({ message: 'Register number and password are required.' }); const student = await get('SELECT * FROM students WHERE register_number = ?', [register_number.trim().toUpperCase()]); if (!student || !bcrypt.compareSync(password, student.password)) return res.status(401).json({ message: 'Invalid Register Number or Password.' }); sessionCookie(res, { role: 'student', studentId: student.student_id }); res.json({ user: safeStudent(student) }); } catch (error) { res.status(500).json({ message: 'Unable to complete login.' }); } });
app.post('/api/auth/admin-login', async (req, res) => { try { const { username, password } = req.body; const admin = await get('SELECT * FROM admins WHERE username = ?', [username]); if (!admin || !bcrypt.compareSync(password || '', admin.password)) return res.status(401).json({ message: 'Invalid administrator credentials.' }); sessionCookie(res, { role: 'admin', adminId: admin.admin_id }); res.json({ user: { role: 'admin', name: admin.name, username: admin.username } }); } catch (error) { res.status(500).json({ message: 'Unable to complete login.' }); } });
app.post('/api/auth/logout', (req, res) => { const token = (req.headers.cookie || '').match(/scm_session=([^;]+)/)?.[1]; if (token) sessions.delete(token); res.setHeader('Set-Cookie', 'scm_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'); res.json({ success: true }); });
app.get('/api/auth/me', requireAuth, async (req, res) => { if (req.user.role === 'admin') return res.json({ user: { role: 'admin', adminId: req.user.adminId } }); res.json({ user: safeStudent(await get(studentQuery, [req.user.studentId])) }); });

app.get('/api/student/me', requireAuth, async (req, res) => {
  try { if (req.user.role !== 'student') return res.status(403).json({ message: 'Student access is required.' }); const id = req.user.studentId; const student = safeStudent(await get(studentQuery, [id])); const attendance = await all('SELECT a.*, sub.subject_name, sub.code FROM attendance a JOIN subjects sub ON sub.subject_id=a.subject_id WHERE a.student_id=? ORDER BY sub.subject_id', [id]); const marks = await all('SELECT m.*, sub.subject_name, sub.code, ROUND((m.test1+m.test2+m.assignment),1) total, ROUND((m.test1+m.test2+m.assignment)*2,1) percentage FROM internal_marks m JOIN subjects sub ON sub.subject_id=m.subject_id WHERE m.student_id=? ORDER BY sub.subject_id', [id]); const timetable = await all('SELECT t.*, f.name faculty_name FROM timetable t LEFT JOIN faculty f ON f.faculty_id=t.faculty_id WHERE t.department=? AND t.semester=? AND t.section=? ORDER BY t.timetable_id', [student.department, student.semester, student.section]); const notifications = await all('SELECT * FROM notifications WHERE student_id=? ORDER BY date DESC', [id]); const notices = await all('SELECT * FROM notices ORDER BY priority DESC, date DESC'); const faculty = await all('SELECT * FROM faculty ORDER BY name'); let materials = await all('SELECT * FROM study_materials WHERE department=? AND semester=? ORDER BY subject, unit', [student.department, student.semester]); if (!materials.length) { const defaults = [['Database Systems','Unit 1','Relational Model Notes','notes'],['Database Systems','Unit 2','Normalization Question Paper','question-paper'],['Artificial Intelligence','Unit 1','Search Algorithms PPT','ppt'],['Computer Networks','Unit 3','Transport Layer Important Questions','important-questions']]; for (const material of defaults) await run('INSERT INTO study_materials (department,semester,subject,unit,title,material_type) VALUES (?,?,?,?,?,?)', [student.department, student.semester, ...material]); materials = await all('SELECT * FROM study_materials WHERE department=? AND semester=? ORDER BY subject, unit', [student.department, student.semester]); } const calendar = await all('SELECT * FROM academic_calendar ORDER BY date'); res.json({ student, attendance, marks, timetable, notifications, notices, faculty, materials, calendar }); } catch (error) { console.error(error); res.status(500).json({ message: 'Unable to load student data.' }); }
});
app.put('/api/student/me/profile', requireAuth, async (req, res) => { if (req.user.role !== 'student') return res.status(403).json({ message: 'Student access is required.' }); const { phone, email } = req.body; if (!email || !phone) return res.status(400).json({ message: 'Email and phone are required.' }); try { await run('UPDATE students SET email=?, phone=? WHERE student_id=?', [email, phone, req.user.studentId]); res.json({ user: safeStudent(await get(studentQuery, [req.user.studentId])) }); } catch (error) { res.status(400).json({ message: 'That email may already be in use.' }); } });
app.put('/api/student/me/password', requireAuth, async (req, res) => { const student = await get('SELECT * FROM students WHERE student_id=?', [req.user.studentId]); if (!student || !bcrypt.compareSync(req.body.current_password || '', student.password)) return res.status(400).json({ message: 'Current password is incorrect.' }); if (!req.body.new_password || req.body.new_password.length < 6) return res.status(400).json({ message: 'New password must be at least 6 characters.' }); await run('UPDATE students SET password=? WHERE student_id=?', [hash(req.body.new_password), req.user.studentId]); res.json({ message: 'Password changed successfully.' }); });
app.post('/api/student/me/notifications/read', requireAuth, async (req, res) => { await run('UPDATE notifications SET read_status=1 WHERE student_id=?', [req.user.studentId]); res.json({ success: true }); });

app.get('/api/admin/materials', requireAuth, requireAdmin, async (req, res) => res.json({ materials: await all('SELECT * FROM study_materials ORDER BY department, semester, subject, unit') }));
app.post('/api/admin/materials', requireAuth, requireAdmin, async (req, res) => {
  const { department, semester, subject, unit, title, material_type, file } = req.body;
  if (!department || !semester || !subject || !unit || !title || !material_type) return res.status(400).json({ message: 'Department, semester, subject, unit, title, and material type are required.' });
  try {
    const result = await run('INSERT INTO study_materials (department,semester,subject,unit,title,material_type,file) VALUES (?,?,?,?,?,?,?)', [department.trim().toUpperCase(), Number(semester), subject.trim(), unit.trim(), title.trim(), material_type.trim().toLowerCase(), file || null]);
    res.status(201).json({ material: await get('SELECT * FROM study_materials WHERE material_id=?', [result.id]) });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: 'Unable to upload study material.' });
  }
});

app.get('/api/admin/students', requireAuth, requireAdmin, async (req, res) => res.json({ students: await all('SELECT student_id,register_number,name,department,year,semester,section,email,phone,profile_photo FROM students ORDER BY name') }));
app.post('/api/admin/students', requireAuth, requireAdmin, async (req, res) => { const { register_number,name,department,year,semester,section,email,phone,password } = req.body; if (!register_number || !name || !email || !password) return res.status(400).json({ message: 'Name, register number, email, and password are required.' }); try { const result = await run('INSERT INTO students (register_number,name,department,year,semester,section,email,phone,password,profile_photo) VALUES (?,?,?,?,?,?,?,?,?,?)', [register_number.toUpperCase(),name,department || 'CSE',year || 3,semester || 5,section || 'A',email,phone || '',hash(password),'https://i.pravatar.cc/160?img=32']); res.status(201).json({ student: await get('SELECT student_id,register_number,name,department,year,semester,section,email,phone,profile_photo FROM students WHERE student_id=?', [result.id]) }); } catch (error) { res.status(400).json({ message: 'Register number or email already exists.' }); } });
app.put('/api/admin/students/:id', requireAuth, requireAdmin, async (req, res) => { const { name,department,year,semester,section,email,phone } = req.body; try { await run('UPDATE students SET name=?,department=?,year=?,semester=?,section=?,email=?,phone=? WHERE student_id=?', [name,department,year,semester,section,email,phone,req.params.id]); res.json({ success: true }); } catch (error) { res.status(400).json({ message: 'Unable to update student.' }); } });
app.delete('/api/admin/students/:id', requireAuth, requireAdmin, async (req, res) => { await run('DELETE FROM students WHERE student_id=?', [req.params.id]); res.json({ success: true }); });
app.get('/api/admin/summary', requireAuth, requireAdmin, async (req, res) => res.json({ students: (await get('SELECT COUNT(*) count FROM students')).count, faculty: (await get('SELECT COUNT(*) count FROM faculty')).count, notices: (await get('SELECT COUNT(*) count FROM notices')).count, materials: (await get('SELECT COUNT(*) count FROM study_materials')).count }));

app.use('/api', (req, res) => res.status(404).json({ message: 'API endpoint not found.' }));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

initializeDatabase().then(() => app.listen(PORT, () => console.log(`Smart College running at http://localhost:${PORT}`))).catch(error => { console.error('Database initialization failed:', error); process.exit(1); });