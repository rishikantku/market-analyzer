const express = require('express');
const { graphqlHTTP } = require('express-graphql');
const { buildSchema } = require('graphql');
const cors = require('cors');
const { createClient } = require('redis');

// --- Redis Setup ---
const redisClient = createClient({
  url: 'redis://redis:6379'
});

redisClient.on('error', (err) => console.log('Redis Client Error', err));

(async () => {
  await redisClient.connect();
  // Seed initial data if empty
  const exists = await redisClient.exists('cat_1');
  if (!exists) {
    console.log("Seeding initial data...");
    await redisClient.hSet('cat_1', { name: "Electronics", amount: 15000.50 });
    await redisClient.hSet('cat_2', { name: "Home & Garden", amount: 8200.00 });
    await redisClient.hSet('cat_3', { name: "Fashion", amount: 5600.75 });
  }
})();

// --- GraphQL Schema ---
const schema = buildSchema(`
  type CategorySales {
    categoryId: ID!
    name: String!
    amount: Float!
  }

  type TopSalesResponse {
    categories: [CategorySales!]!
    totalRevenue: Float!
    currency: String!
  }

  type Query {
    getTopSales(merchantId: ID!, limit: Int): TopSalesResponse
  }
`);

// --- Resolvers ---
const root = {
  getTopSales: async ({ merchantId, limit = 10 }) => {
    // Fetch all keys matching category pattern (simplified for demo)
    // In production, we'd use a Set for IDs or specific keys per merchant
    const keys = ['cat_1', 'cat_2', 'cat_3'];

    const categories = [];
    let total = 0.0;

    for (const key of keys) {
      const data = await redisClient.hGetAll(key);
      if (data && data.name) {
        const amount = parseFloat(data.amount);
        total += amount;
        categories.push({
          categoryId: key,
          name: data.name,
          amount: amount
        });
      }
    }

    // Sort desc
    categories.sort((a, b) => b.amount - a.amount);

    return {
      categories: categories,
      totalRevenue: total,
      currency: "USD"
    };
  }
};

// --- Server Setup ---
const app = express();
app.use(cors());

app.use('/graphql', graphqlHTTP({
  schema: schema,
  rootValue: root,
  graphiql: true,
}));

const PORT = 4000;
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}/graphql`);
});
