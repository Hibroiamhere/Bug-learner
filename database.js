// Pure JS in-memory mini SQL engine that actually parses SQL strings
// VULNERABLE by design - injected SQL actually executes!

class MiniSQL {
  constructor() {
    this.tables = {};
  }

  createTable(name, columns) {
    this.tables[name] = { columns, rows: [] };
  }

  insert(name, row) {
    this.tables[name].rows.push(row);
  }

  // Execute raw SQL string
  exec(sql) {
    sql = sql.trim();
    // Remove trailing semicolons
    sql = sql.replace(/;+$/, '').trim();
    const upper = sql.toUpperCase();

    if (upper.startsWith('SELECT')) return this._execSelect(sql);
    if (upper.startsWith('UPDATE')) return this._execUpdate(sql);
    if (upper.startsWith('INSERT')) return this._execInsert(sql);
    if (upper.startsWith('DELETE')) return this._execDelete(sql);

    return { type: 'unknown' };
  }

  _stripComments(sql) {
    // Remove -- comments (everything after -- to end of line)
    return sql.replace(/--.*$/gm, '').trim();
  }

  _execSelect(sql) {
    // Strip SQL comments first (this is what makes -- injection work)
    const stripped = this._stripComments(sql);

    // Parse: SELECT col1, col2 FROM table [WHERE condition]
    const selectMatch = stripped.match(/SELECT\s+(.+?)\s+FROM\s+(\w+)\s*(.*)/i);
    if (!selectMatch) return { type: 'error', error: 'Invalid SELECT', data: [] };

    const colStr = selectMatch[1];
    const tableName = selectMatch[2];
    const rest = selectMatch[3].trim();

    if (!this.tables[tableName]) return { type: 'error', error: `Table ${tableName} not found`, data: [] };

    const table = this.tables[tableName];

    // Parse columns
    let cols;
    if (colStr.trim() === '*') {
      cols = table.columns.map(c => c.name);
    } else {
      cols = colStr.split(',').map(c => c.trim());
    }

    // Start with all rows
    let rows = [...table.rows];

    // Parse WHERE
    const whereMatch = rest.match(/WHERE\s+(.+)/i);
    if (whereMatch) {
      const whereClause = whereMatch[1].trim();
      rows = rows.filter(row => this._evalCondition(row, table, whereClause));
    }

    // Project columns
    const result = rows.map(row => {
      const obj = {};
      cols.forEach(col => {
        const colName = col.includes('.') ? col.split('.')[1] : col;
        // Try to find column case-insensitively
        const colDef = table.columns.find(c => c.name.toLowerCase() === colName.toLowerCase());
        if (colDef) {
          obj[colDef.name] = row[colDef.index];
        } else {
          // Column not found, might be from injection - set to null
          obj[colName] = null;
        }
      });
      return obj;
    });

    return { type: 'select', data: result };
  }

  _evalCondition(row, table, condition) {
    try {
      let expr = condition;

      // Sort columns by name length (longest first) to avoid partial replacements
      const sortedCols = [...table.columns].sort((a, b) => b.name.length - a.name.length);

      for (const col of sortedCols) {
        const val = row[col.index];
        let replacement;
        if (typeof val === 'string') {
          replacement = `"${val.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
        } else if (val === null || val === undefined) {
          replacement = 'null';
        } else {
          replacement = String(val);
        }
        // Replace column name as a word boundary
        expr = expr.replace(new RegExp(`\\b${col.name}\\b`, 'gi'), replacement);
      }

      // Replace SQL string quotes: 'value' → "value" for JS eval
      expr = expr.replace(/'([^']*)'/g, '"$1"');

      // Replace SQL operators with JS equivalents
      expr = expr.replace(/\bAND\b/gi, '&&');
      expr = expr.replace(/\bOR\b/gi, '||');
      expr = expr.replace(/<>/g, '!=');
      expr = expr.replace(/\bTRUE\b/gi, 'true');
      expr = expr.replace(/\bFALSE\b/gi, 'false');

      // Convert SQL = to JS == (but not !=, <=, >=, ==)
      expr = expr.replace(/([^!=<>])=([^=])/g, '$1==$2');
      expr = expr.replace(/^=([^=])/g, '==$1');

      // Evaluate
      const result = new Function(`"use strict"; return (${expr})`)();
      return !!result;
    } catch (e) {
      return false;
    }
  }

  _execUpdate(sql) {
    const match = sql.match(/UPDATE\s+(\w+)\s+SET\s+(\w+)\s*=\s*'([^']*)'\s+WHERE\s+(\w+)\s*=\s*(\d+)/i);
    if (!match) return { type: 'error', error: 'Invalid UPDATE' };
    const [, tableName, setCol, setVal, whereCol, whereVal] = match;
    if (!this.tables[tableName]) return { type: 'error', error: 'Table not found' };
    const table = this.tables[tableName];
    const setIdx = table.columns.findIndex(c => c.name.toLowerCase() === setCol.toLowerCase());
    const whereIdx = table.columns.findIndex(c => c.name.toLowerCase() === whereCol.toLowerCase());
    let count = 0;
    table.rows.forEach(row => {
      if (String(row[whereIdx]) === String(whereVal)) {
        row[setIdx] = setVal;
        count++;
      }
    });
    return { type: 'update', changes: count };
  }

  _execInsert(sql) {
    const match = sql.match(/INSERT\s+INTO\s+(\w+)\s+VALUES\s*\((.+)\)/i);
    if (!match) return { type: 'error', error: 'Invalid INSERT' };
    const tableName = match[1];
    const valStr = match[2];
    if (!this.tables[tableName]) return { type: 'error', error: 'Table not found' };
    const values = this._parseValues(valStr);
    this.tables[tableName].rows.push(values);
    return { type: 'insert' };
  }

  _parseValues(valStr) {
    const values = [];
    let current = '';
    let inString = false;
    let stringChar = '';

    for (let i = 0; i < valStr.length; i++) {
      const ch = valStr[i];
      if (inString) {
        if (ch === stringChar) {
          inString = false;
          values.push(current);
          current = '';
        } else {
          current += ch;
        }
      } else {
        if (ch === "'" || ch === '"') {
          inString = true;
          stringChar = ch;
          current = '';
        } else if (ch === ',') {
          const v = current.trim();
          if (v !== '') {
            values.push(!isNaN(v) ? Number(v) : v);
          }
          current = '';
        } else {
          current += ch;
        }
      }
    }
    const last = current.trim();
    if (last !== '') {
      values.push(!isNaN(last) ? Number(last) : last);
    }
    return values;
  }

  _execDelete(sql) {
    const match = sql.match(/DELETE\s+FROM\s+(\w+)/i);
    if (!match) return { type: 'error', error: 'Invalid DELETE' };
    const tableName = match[1];
    if (this.tables[tableName]) {
      this.tables[tableName].rows = [];
    }
    return { type: 'delete' };
  }

  // Prepared statement interface (safe - uses parameterized queries)
  prepare(sql) {
    return {
      all: (...params) => {
        const finalSql = this._bind(sql, params);
        const result = this.exec(finalSql);
        return result.type === 'select' ? result.data : [];
      },
      get: (...params) => {
        const finalSql = this._bind(sql, params);
        const result = this.exec(finalSql);
        return result.type === 'select' && result.data.length > 0 ? result.data[0] : null;
      },
      run: (...params) => {
        const finalSql = this._bind(sql, params);
        return this.exec(finalSql);
      }
    };
  }

  _bind(sql, params) {
    let i = 0;
    return sql.replace(/\?/g, () => {
      if (i >= params.length) return 'NULL';
      const val = params[i++];
      if (typeof val === 'string') return `'${val.replace(/'/g, "''")}'`;
      if (val === undefined || val === null) return 'NULL';
      return String(val);
    });
  }
}

// ─── INITIALIZE DATABASE ───
const db = new MiniSQL();

// Create tables
db.createTable('users', [
  { name: 'id', index: 0 },
  { name: 'username', index: 1 },
  { name: 'password', index: 2 },
  { name: 'email', index: 3 },
  { name: 'role', index: 4 }
]);

db.createTable('profiles', [
  { name: 'id', index: 0 },
  { name: 'name', index: 1 },
  { name: 'email', index: 2 },
  { name: 'phone', index: 3 },
  { name: 'apiKey', index: 4 },
  { name: 'ssn', index: 5 },
  { name: 'bio', index: 6 }
]);

db.createTable('products', [
  { name: 'id', index: 0 },
  { name: 'name', index: 1 },
  { name: 'price', index: 2 },
  { name: 'description', index: 3 },
  { name: 'category', index: 4 }
]);

db.createTable('comments', [
  { name: 'id', index: 0 },
  { name: 'author', index: 1 },
  { name: 'text', index: 2 }
]);

// Seed data
db.insert('users', [1, 'admin', 'admin123', 'admin@buglearner.local', 'admin']);
db.insert('users', [2, 'user', 'password123', 'user@buglearner.local', 'user']);
db.insert('users', [3, 'bob', 'bob456', 'bob@buglearner.local', 'user']);
db.insert('users', [4, 'alice', 'alice789', 'alice@buglearner.local', 'user']);

db.insert('profiles', [1, 'Admin User', 'admin@buglearner.local', '555-0001', 'ak_admin_sk_9f8e7d6c5b', '123-45-6789', 'System administrator']);
db.insert('profiles', [2, 'Regular User', 'user@buglearner.local', '555-0002', 'ak_user_sk_4a3b2c1d0e', '987-65-4321', 'Just a regular user']);
db.insert('profiles', [3, 'Bob Smith', 'bob@buglearner.local', '555-0003', 'ak_bob_sk_7f8e9d0c1b', '456-78-9012', 'Bob here']);
db.insert('profiles', [4, 'Alice Jones', 'alice@buglearner.local', '555-0004', 'ak_alice_sk_2c3d4e5f6g', '321-54-8765', 'Alice here']);

db.insert('products', [1, 'Laptop', 999.99, 'High performance laptop', 'electronics']);
db.insert('products', [2, 'Phone', 699.99, 'Smart phone', 'electronics']);
db.insert('products', [3, 'Book', 19.99, 'Learning book', 'books']);
db.insert('products', [4, 'Shirt', 29.99, 'Cotton shirt', 'clothing']);
db.insert('products', [5, 'Keyboard', 79.99, 'Mechanical keyboard', 'electronics']);

db.insert('comments', [1, 'Admin', 'Welcome to BugLearner! Practice your bug hunting skills here.']);
db.insert('comments', [2, 'User1', 'This platform is great for learning!']);

let commentId = 3;

// ─── EXPORT ───
module.exports = {
  prepare(sql) {
    return db.prepare(sql);
  },
  exec(sql) {
    return db.exec(sql);
  },
  reset() {
    db.tables.comments.rows = [];
    db.insert('comments', [1, 'Admin', 'Welcome to BugLearner! Practice your bug hunting skills here.']);
    db.insert('comments', [2, 'User1', 'This platform is great for learning!']);
    commentId = 3;

    // Reset profiles
    db.tables.profiles.rows = [];
    db.insert('profiles', [1, 'Admin User', 'admin@buglearner.local', '555-0001', 'ak_admin_sk_9f8e7d6c5b', '123-45-6789', 'System administrator']);
    db.insert('profiles', [2, 'Regular User', 'user@buglearner.local', '555-0002', 'ak_user_sk_4a3b2c1d0e', '987-65-4321', 'Just a regular user']);
    db.insert('profiles', [3, 'Bob Smith', 'bob@buglearner.local', '555-0003', 'ak_bob_sk_7f8e9d0c1b', '456-78-9012', 'Bob here']);
    db.insert('profiles', [4, 'Alice Jones', 'alice@buglearner.local', '555-0004', 'ak_alice_sk_2c3d4e5f6g', '321-54-8765', 'Alice here']);
  },
  rawExec(sql) {
    return db.exec(sql);
  },
  nextCommentId() {
    return commentId++;
  }
};
