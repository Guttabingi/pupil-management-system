
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import pool from '../src/config/db.js';

dotenv.config();

const rl = readline.createInterface({ input, output });

try {
    const existingAdmin = await pool.query(
        "SELECT id FROM staff_users WHERE role = 'administrator' LIMIT 1"
    );

    if (existingAdmin.rows.length > 0) {
        console.log('An administrator account already exists.');
        process.exitCode = 0;
    } else {
        const fullName = (await rl.question('Administrator full name: ')).trim();
        const email = (await rl.question('Administrator email: ')).trim().toLowerCase();
        const password = await rl.question('Temporary password (input will be visible): ');

        if (!fullName || !email || password.length < 8) {
            throw new Error('Enter all details and use a password of at least 8 characters.');
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const result = await pool.query(
            `INSERT INTO staff_users (full_name, email, password_hash, role)
             VALUES ($1, $2, $3, 'administrator')
             RETURNING id, full_name, email, role`,
            [fullName, email, passwordHash]
        );

        console.log('First administrator created successfully:');
        console.log(result.rows[0]);
        console.log('Keep the temporary password secure and change it after login.');
    }
} catch (error) {
    console.error('Administrator setup failed:', error.message);
    process.exitCode = 1;
} finally {
    rl.close();
    await pool.end();
}
