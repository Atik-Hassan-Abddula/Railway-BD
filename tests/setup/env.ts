/**
 * Test environment safety net.
 *
 * MONGODB_URI is explicitly empty so that any accidentally unmocked database
 * call fails immediately instead of ever reaching the production Atlas
 * cluster. Tests that need persistence must mock repositories.
 */
process.env.MONGODB_URI = "";
