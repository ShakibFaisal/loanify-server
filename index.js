const express = require("express");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
require("dotenv").config();
const cors = require("cors");
const app = express();
app.use(express.json());
app.use(cors());
const verifyFBToken = async (req, res, next) => {
    const token = req.headers.authorization;

    if (!token) {
        return res.status(401).send({ message: 'unauthorized access' })
    }

    try {
        const idToken = token.split(' ')[1];
        const decoded = await admin.auth().verifyIdToken(idToken);
        console.log('decoded in the token', decoded);
        req.decoded_email = decoded.email;
        next();
    }
    catch (err) {
        return res.status(401).send({ message: 'unauthorized access' })
    }


}

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.ro7vec0.mongodb.net/?appName=Cluster0`;
const port = process.env.port || 3000;
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});
async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    const loanDB = client.db("loanify");
    const loancollection = loanDB.collection("loans");
    const loanapply = loanDB.collection("loan-apply");
    const userCollection = loanDB.collection("users");
    app.get("/loans", async (req, res) => {
      const cursor = loancollection.find();
      const result = await cursor.toArray();
      res.send(result);
    });
    app.get("/loans-sort", async (req, res) => {
      const cursor = loancollection.find().limit(6);
      const result = await cursor.toArray();
      res.send(result);
    });
    app.post("/loans", async (req, res) => {
      const newloan = req.body;

      const result = await loancollection.insertOne(newloan);
      res.send(result);
    });
    app.get("/loans/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await loancollection.findOne(query);
      res.send(result);
    });
    // user
    app.post("/users", async (req, res) => {
      const user = req.body;

      // check if user already exists
      const existingUser = await userCollection.findOne({ email: user.email });
      if (existingUser) {
        return res.send({ message: "User already exists" });
      }

      user.createdAt = new Date();

      const result = await userCollection.insertOne(user);
      res.send(result);
    });

    app.get("/users/:email/role", async (req, res) => {
      const email = req.params.email;
      const query = { email };
      const user = await userCollection.findOne(query);
      res.send({ role: user?.role || "browser" });
    });
    app.get("/users", async (req, res) => {
    
      const user = await userCollection.find();
      const result = await user.toArray();
      res.send(result);
    });
  

// Update user role
   app.patch('/users/:id/role', async (req, res) => {
            const id = req.params.id;
            const roleInfo = req.body;
            const query = { _id: new ObjectId(id) }
            const updatedDoc = {
                $set: {
                    role: roleInfo.role
                }
            }
            const result = await userCollection.updateOne(query, updatedDoc)
            res.send(result);
        })

    // POST: Loan Application
    app.post("/loan-applications", async (req, res) => {
      try {
        const application = req.body;

        if (!application.userEmail || !application.loanId) {
          return res.status(400).send({ message: "Missing required fields" });
        }

        const result = await loanapply.insertOne({
          ...application,
          status: "Pending",
          applicationFeeStatus: "Unpaid",
          createdAt: new Date(),
        });

        res.send(result);
      } catch (error) {
        res.status(500).send({ message: "Failed to submit application" });
      }
    });
    app.get("/my-loans", async (req, res) => {
      const email = req.query.email;

      const query = {};
      if (email) {
        query.userEmail = email;
      }

      const cursor = loanapply.find(query);
      const result = await cursor.toArray();

      res.send(result);
    });

    // Send a ping to confirm a successful connection
    await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );
  } finally {
  }
}
run().catch(console.dir);

app.get("/", (req, res) => {
  res.send("Hello World!");
});

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
