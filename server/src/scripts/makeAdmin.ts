import { connectDB } from "../config/db.js";
import { Organization } from "../models/Organization.js";

const rawEmail = process.argv[2]?.trim().toLowerCase();

if (!rawEmail) {
  console.error(
    "Usage: npm run admin:promote --workspace=server -- <organization-email>"
  );
  process.exit(1);
}

let conn = null;

try {
  conn = await connectDB();
  if (!conn) {
    throw new Error("Database connection unavailable");
  }

  const existingAdmin = await Organization.findOne({
    role: "admin",
    email: { $ne: rawEmail },
  }).select("name email");

  if (existingAdmin) {
    console.error(
      `[admin] A Site Manager admin already exists (${existingAdmin.email}). Only one Site Manager admin is allowed.`
    );
    process.exitCode = 1;
  } else {
    const org = await Organization.findOneAndUpdate(
      { email: rawEmail },
      { $set: { role: "admin", isActive: true } },
      { new: true }
    );

    if (!org) {
      console.error(`[admin] No organization found with email: ${rawEmail}`);
      process.exitCode = 1;
    } else {
      console.log(`[admin] Promoted "${org.name}" (${org.email}) to admin.`);
    }
  }
} finally {
  if (conn) {
    await conn.disconnect();
  }
}
