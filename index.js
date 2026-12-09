import express from "express";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const app = express();
const port = process.env.PORT || 3001;
const statuses = new Set(["open", "in-progress", "done"]);

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_ANON_KEY) are required.",
  );
}

const supabase = createClient(supabaseUrl, supabaseKey);
const itemsTable = process.env.SUPABASE_ITEMS_TABLE || "items";

app.use(express.json());
app.use((_, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
  next();
});
app.options("*", (_, res) => res.sendStatus(204));

function validate(body) {
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const description =
    typeof body.description === "string" ? body.description.trim() : "";
  if (!title || title.length > 120)
    return { error: "Title is required and must be <= 120 chars." };
  if (description.length > 500)
    return { error: "Description must be <= 500 chars." };
  if (!statuses.has(body.status)) return { error: "Invalid status." };
  return { value: { title, description, status: body.status } };
}

function toApiItem(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    createdAt: row.created_at,
  };
}

function throwSupabaseError(error) {
  if (error) throw error;
}

app.get("/api/items", async (_, res, next) => {
  try {
    const { data, error } = await supabase
      .from(itemsTable)
      .select("id,title,description,status,created_at")
      .order("created_at", { ascending: false });
    throwSupabaseError(error);
    res.json((data || []).map(toApiItem));
  } catch (e) {
    next(e);
  }
});

app.post("/api/items", async (req, res, next) => {
  const { error, value } = validate(req.body);
  if (error) return res.status(400).json({ error });
  try {
    const item = {
      id: randomUUID(),
      ...value,
      created_at: new Date().toISOString(),
    };
    const { data, error: insertError } = await supabase
      .from(itemsTable)
      .insert(item)
      .select("id,title,description,status,created_at")
      .single();
    throwSupabaseError(insertError);
    res.status(201).json(toApiItem(data));
  } catch (e) {
    next(e);
  }
});

app.put("/api/items/:id", async (req, res, next) => {
  const { error, value } = validate(req.body);
  if (error) return res.status(400).json({ error });
  try {
    const { data, error: updateError } = await supabase
      .from(itemsTable)
      .update(value)
      .eq("id", req.params.id)
      .select("id,title,description,status,created_at");
    throwSupabaseError(updateError);
    if (!data || data.length === 0)
      return res.status(404).json({ error: "Task not found." });
    res.json(toApiItem(data[0]));
  } catch (e) {
    next(e);
  }
});

app.delete("/api/items/:id", async (req, res, next) => {
  try {
    const { data, error: deleteError } = await supabase
      .from(itemsTable)
      .delete()
      .eq("id", req.params.id)
      .select("id");
    throwSupabaseError(deleteError);
    if (!data || data.length === 0)
      return res.status(404).json({ error: "Task not found." });
    res.status(204).end();
  } catch (e) {
    next(e);
  }
});

app.use((_, res) => res.status(404).json({ error: "Not found." }));
app.use((err, _, res, __) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error." });
});

app.listen(port, () => console.log(`API running on http://localhost:${port}`));
