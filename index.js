const express = require("express");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
require("dotenv").config();
const cors = require("cors");
const app = express();
app.use(express.json());

app.use(cors());

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.ro7vec0.mongodb.net/?appName=Cluster0`;
const port = process.env.port || 3000;
const admin = require("firebase-admin");

const serviceAccount = require("./loanify-8951e-firebase-adminsdk.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});
const verifyFBToken = async (req, res, next) => {
  const token = req.headers.authorization;

  if (!token) {
    return res.status(401).send({ message: "unauthorized access" });
  }

  try {
    const idToken = token.split(" ")[1];
    const decoded = await admin.auth().verifyIdToken(idToken);
    console.log("decoded in the token", decoded);
    req.decoded_email = decoded.email;
    next();
  } catch (err) {
    return res.status(401).send({ message: "unauthorized access" });
  }
};

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});
async function run() {
  try {
    const loanDB = client.db("loanify");
    const loancollection = loanDB.collection("loans");
    const loanapply = loanDB.collection("loan-apply");
    const userCollection = loanDB.collection("users");
    // Loan related API
    app.get("/loans", async (req, res) => {
      const cursor = loancollection.find();
      const result = await cursor.toArray();
      res.send(result);
    });
    app.get("/loans-sort", async (req, res) => {
      const query = { showOnHome: true };

      const cursor = loancollection.find(query).limit(6);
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
    app.patch("/loans/:id", async (req, res) => {
      try {
        const id = req.params.id;
        const data = req.body;

        delete data._id;

        const query = { _id: new ObjectId(id) };
        const updatedDoc = { $set: data };

        const result = await loancollection.updateOne(query, updatedDoc);

        if (result.matchedCount === 0) {
          return res.status(404).send({ message: "Loan not found" });
        }

        res.send({ success: true, message: "Loan updated successfully" });
      } catch (error) {
        console.error("Update loan error:", error);
        res.status(500).send({ message: "Failed to update loan" });
      }
    });
    // delete loans
    app.delete("/loans/:id", async (req, res) => {
      try {
        const id = req.params.id;
        const result = await loancollection.deleteOne({
          _id: new ObjectId(id),
        });

        res.send({ success: true });
      } catch (error) {
        res.status(500).send({ message: "Failed to delete loan" });
      }
    });
    // show on home
    app.patch("/loans/:id/show-home", async (req, res) => {
      try {
        const id = req.params.id;
        const { showOnHome } = req.body;

        const result = await loancollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { showOnHome } }
        );

        res.send({ success: true });
      } catch (error) {
        res.status(500).send({ message: "Failed to update showOnHome" });
      }
    });

    // user Related API
    app.post("/users", async (req, res) => {
      const user = req.body;

      const existingUser = await userCollection.findOne({ email: user.email });
      if (existingUser) {
        return res.send({ message: "User already exists" });
      }

      user.createdAt = new Date();

      const result = await userCollection.insertOne(user);
      res.send(result);
    });

    app.get("/users/:email/role", verifyFBToken, async (req, res) => {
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
    app.patch("/users/:id/role", async (req, res) => {
      const id = req.params.id;
      const roleInfo = req.body;
      const query = { _id: new ObjectId(id) };
      const updatedDoc = {
        $set: {
          role: roleInfo.role,
        },
      };
      const result = await userCollection.updateOne(query, updatedDoc);
      res.send(result);
    });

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
    app.get("/my-loans", verifyFBToken, async (req, res) => {
      const email = req.query.email;

      const query = {};
      if (email) {
        query.userEmail = email;
      }

      const cursor = loanapply.find(query);
      const result = await cursor.toArray();

      res.send(result);
    });
    app.patch("/loans/:id/cancel", async (req, res) => {
      try {
        const id = req.params.id;
        const loan = await loanapply.findOne({ _id: new ObjectId(id) });

        if (!loan) return res.status(404).json({ message: "Loan not found" });
        if (loan.status !== "Pending")
          return res
            .status(400)
            .json({ message: "Only pending loans can be canceled" });

        await loanapply.updateOne(
          { _id: new ObjectId(id) },
          { $set: { status: "Canceled", canceledAt: new Date() } }
        );

        res.json({ message: "Loan canceled successfully" });
      } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Internal server error" });
      }
    });

    app.get("/loan-applications", async (req, res) => {
      const user = await loanapply.find();
      const result = await user.toArray();
      res.send(result);
    });

    app.get("/loan-applications/approved", async (req, res) => {
      try {
        const applications = await loanapply
          .find({ status: "Approved" })
          .toArray();

        res.send(applications);
      } catch (err) {
        console.error("Failed to fetch approved applications:", err);
        res
          .status(500)
          .send({ message: "Failed to fetch approved applications" });
      }
    });

    // Get all pending loan applications
    app.get("/loan-applications/pending", async (req, res) => {
      try {
        const pendingLoans = await loanapply
          .find({ status: "Pending" })
          .toArray();
        res.send(pendingLoans);
      } catch (err) {
        console.error(err);
        res.status(500).send({ message: "Failed to fetch pending loans" });
      }
    });
    app.patch("/loan-applications/:id/approve", async (req, res) => {
      try {
        const id = req.params.id;
        const result = await loanapply.updateOne(
          { _id: new ObjectId(id) },
          { $set: { status: "Approved", approvedAt: new Date() } }
        );
        res.send({ message: "Loan approved successfully" });
      } catch (err) {
        console.error(err);
        res.status(500).send({ message: "Failed to approve loan" });
      }
    });
    app.patch("/loan-applications/:id/reject", async (req, res) => {
      try {
        const id = req.params.id;
        const result = await loanapply.updateOne(
          { _id: new ObjectId(id) },
          { $set: { status: "Rejected" } }
        );
        res.send({ message: "Loan rejected successfully" });
      } catch (err) {
        console.error(err);
        res.status(500).send({ message: "Failed to reject loan" });
      }
    });
    // payment
    app.post("/loan-fee-checkout-session", async (req, res) => {
      const paymentInfo = req.body;

    
      const amount = 10 * 100;

      const session = await stripe.checkout.sessions.create({
        line_items: [
          {
            price_data: {
              currency: "usd",
              unit_amount: amount,
              product_data: {
                name: `Loan Application Fee - ${paymentInfo.loanTitle}`,
              },
            },
            quantity: 1,
          },
        ],
        mode: "payment",
        metadata: {
          loanId: paymentInfo.loanId,
        },
        customer_email: paymentInfo.userEmail,
        success_url: `${process.env.SITE_DOMAIN}/dashboard/payment-success?loanId=${paymentInfo.loanId}`,
        cancel_url: `${process.env.SITE_DOMAIN}/dashboard/payment-cancelled`,
      });

      res.send({ url: session.url });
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
