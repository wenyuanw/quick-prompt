import { expect, it, vi } from "vitest"
import { fetchNotionPrompts } from "@/entrypoints/content/utils/notionSync"

it("keeps trailing newlines across Notion rich text segments", async () => {
  const fetch = vi.spyOn(globalThis, "fetch")
  try {
    fetch.mockResolvedValueOnce(Response.json({ properties: { Title: { type: "title" } } }))
    fetch.mockResolvedValueOnce(Response.json({
      results: [{ properties: { Content: { rich_text: [
        { plain_text: "Prompt" },
        { plain_text: "\n\n" },
      ] } } }],
    }))
    const prompts = await fetchNotionPrompts("test", "test")
    expect(prompts?.[0].content).toBe("Prompt\n\n")
  } finally {
    fetch.mockRestore()
  }
})
