// sql.js is a CJS module — must use dynamic import and unwrap .default
let _sqlModule = null;

async function getSqlModule() {
  if (_sqlModule) return _sqlModule;
  // Dynamic import handles the CJS→ESM bridge in Vite
  const mod = await import('sql.js');
  const init = mod.default ?? mod;
  _sqlModule = await init({ locateFile: () => '/sql-wasm.wasm' });
  return _sqlModule;
}

const SEED_SQL = `
CREATE TABLE Departments (
  dept_id INTEGER PRIMARY KEY,
  dept_name TEXT NOT NULL,
  location TEXT NOT NULL
);

CREATE TABLE Employees (
  emp_id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  dept_id INTEGER,
  salary INTEGER NOT NULL,
  manager_id INTEGER,
  hire_date TEXT NOT NULL,
  FOREIGN KEY (dept_id) REFERENCES Departments(dept_id)
);

CREATE TABLE Users (
  user_id INTEGER PRIMARY KEY,
  username TEXT NOT NULL,
  email TEXT NOT NULL,
  country TEXT NOT NULL,
  signup_date TEXT NOT NULL
);

CREATE TABLE Orders (
  order_id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  amount REAL NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES Users(user_id)
);

INSERT INTO Departments VALUES
  (1, 'Engineering', 'Bengaluru'),
  (2, 'Platform Infra', 'Hyderabad'),
  (3, 'Product Design', 'Mumbai'),
  (4, 'Data Science', 'Bengaluru');

INSERT INTO Employees VALUES
  (101, 'Ananya Rao', 1, 1850000, NULL, '2022-03-14'),
  (102, 'Rohan Verma', 1, 1450000, 101, '2023-06-01'),
  (103, 'Meera Nair', 1, 1600000, 101, '2022-11-20'),
  (104, 'Kabir Mehta', 2, 1720000, NULL, '2021-08-09'),
  (105, 'Ishita Sen', 2, 1280000, 104, '2024-01-15'),
  (106, 'Vikram Joshi', 3, 1340000, NULL, '2023-02-11'),
  (107, 'Diya Kulkarni', 4, 1950000, NULL, '2022-05-23'),
  (108, 'Arjun Das', 4, 1520000, 107, '2023-09-12');

INSERT INTO Users VALUES
  (1, 'aarav_k', 'aarav@example.com', 'India', '2025-01-10'),
  (2, 'priya_m', 'priya@example.com', 'India', '2025-02-14'),
  (3, 'lucas_w', 'lucas@example.com', 'USA', '2025-03-02'),
  (4, 'hana_t', 'hana@example.com', 'Japan', '2025-03-19'),
  (5, 'dev_p', 'dev@example.com', 'India', '2025-04-05');

INSERT INTO Orders VALUES
  (5001, 1, 2400.00, 'completed', '2025-05-01'),
  (5002, 1, 890.50, 'completed', '2025-05-14'),
  (5003, 2, 4120.00, 'completed', '2025-05-18'),
  (5004, 3, 1250.00, 'cancelled', '2025-05-20'),
  (5005, 3, 3300.00, 'completed', '2025-06-02'),
  (5006, 4, 980.00, 'pending', '2025-06-11'),
  (5007, 2, 1750.00, 'completed', '2025-06-15');
`;

export const SQL_SCHEMA_HINT =
  'Tables: Employees(emp_id, name, dept_id, salary, manager_id, hire_date) · Departments(dept_id, dept_name, location) · Users(user_id, username, email, country, signup_date) · Orders(order_id, user_id, amount, status, created_at)';

export async function executeSqlInBrowser(query) {
  try {
    const SQL = await getSqlModule();
    const db = new SQL.Database();
    db.run(SEED_SQL);

    const results = db.exec(query);
    db.close();

    if (!results || results.length === 0) {
      return {
        columns: [],
        rows: [],
        rowCount: 0,
        message: 'Query executed successfully (0 rows returned).',
        error: '',
      };
    }

    const last = results[results.length - 1];
    return {
      columns: last.columns || [],
      rows: last.values || [],
      rowCount: (last.values || []).length,
      message: `Returned ${(last.values || []).length} row(s).`,
      error: '',
    };
  } catch (err) {
    return {
      columns: [],
      rows: [],
      rowCount: 0,
      message: '',
      error: err.message || 'SQL execution error',
    };
  }
}
