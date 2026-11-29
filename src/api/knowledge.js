import api from "./http";

export async function listKnowledge() {
  return (await api.get("/knowledge")).data;
}

export async function uploadKnowledge(file, id) {
  const form = new FormData();
  form.append("file", file);
  const config = { headers: { "Content-Type": undefined }, timeout: 60000 };
  if (id) return (await api.put("/knowledge/" + id + "/file", form, config)).data;
  return (await api.post("/knowledge/files", form, config)).data;
}

export async function importKnowledgeLink(url) {
  return (await api.post("/knowledge/links", { url }, { timeout: 45000 })).data;
}

export async function refreshKnowledgeLink(id) {
  await api.post("/knowledge/" + id + "/refresh", undefined, { timeout: 45000 });
}

export async function deleteKnowledge(id) {
  await api.delete("/knowledge/" + id);
}
