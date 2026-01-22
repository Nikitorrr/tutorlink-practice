const express = require('express');
const bodyParser = require('body-parser');
const bcrypt = require('bcrypt');
const { Pool } = require('pg');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public'));

// Подключение к БД
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/tutorlink'
});

// Получить всех репетиторов
app.get('/api/tutors', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT u.id, u.first_name, u.last_name, t.subject, t.price_per_hour, t.about, t.rating_avg
      FROM users u
      JOIN tutors t ON u.id = t.user_id
      ORDER BY t.rating_avg DESC
    `);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка загрузки репетиторов' });
  }
});

// Получить отзывы
app.get('/api/reviews', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT r.text, r.rating, 
             COALESCE(s.first_name || ' ' || s.last_name, 'Аноним') as student_name
      FROM reviews r
      LEFT JOIN users s ON r.student_id = s.id
      ORDER BY r.created_at DESC
      LIMIT 10
    `);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка загрузки отзывов' });
  }
});

// Регистрация
app.post('/api/register', async (req, res) => {
  const { firstName, lastName, email, phone, role, password } = req.body;

  if (!firstName || !lastName || !email || !password || !role) {
    return res.status(400).json({ error: 'Заполните все поля' });
  }

  try {
    // Хэшируем пароль
    const hashedPassword = await bcrypt.hash(password, 10);

    // Создаём пользователя
    const userResult = await pool.query(
      `INSERT INTO users (first_name, last_name, email, phone, password_hash, role)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [firstName, lastName, email, phone, hashedPassword, role]
    );

    const userId = userResult.rows[0].id;

    // Если репетитор — создаём запись в tutors
    if (role === 'tutor') {
      await pool.query(
        `INSERT INTO tutors (user_id, subject, price_per_hour, about)
         VALUES ($1, $2, $3, $4)`,
        [userId, 'Математика', 800, 'Опытный преподаватель']
      );
    }

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    if (err.code === '23505') {
      res.status(400).json({ error: 'Пользователь с таким email уже существует' });
    } else {
      res.status(500).json({ error: 'Ошибка регистрации' });
    }
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Сервер запущен на порту ${PORT}`);
});