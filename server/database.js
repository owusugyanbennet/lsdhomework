import { neon } from '@neondatabase/serverless'

const toPostgresParameters = (statement) => {
  let index = 0
  return statement.replace(/\?/g, () => `$${++index}`)
}

export async function createDatabase({ connectionString, databasePath }) {
  if (connectionString) {
    const query = neon(connectionString, { fullResults: true })
    const execute = (statement, values = []) => query.query(toPostgresParameters(statement), values)

    return {
      dialect: 'postgres',
      async exec(statement) {
        for (const queryText of statement.split(';').map((part) => part.trim()).filter(Boolean)) {
          await execute(queryText)
        }
      },
      prepare(statement) {
        return {
          async get(...values) {
            const result = await execute(statement, values)
            return result.rows[0]
          },
          async all(...values) {
            const result = await execute(statement, values)
            return result.rows
          },
          async run(...values) {
            const result = await execute(statement, values)
            return { changes: result.rowCount }
          },
        }
      },
    }
  }

  const { default: Database } = await import('better-sqlite3')
  const database = new Database(databasePath)
  database.pragma('journal_mode = WAL')
  database.pragma('foreign_keys = ON')

  return {
    dialect: 'sqlite',
    async exec(statement) {
      database.exec(statement)
    },
    prepare(statement) {
      const query = database.prepare(statement)
      return {
        async get(...values) {
          return query.get(...values)
        },
        async all(...values) {
          return query.all(...values)
        },
        async run(...values) {
          return query.run(...values)
        },
      }
    },
    async close() {
      database.close()
    },
  }
}