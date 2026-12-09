import { expect, it, vi } from "vitest"
import { QuickInjectController } from "@/entrypoints/content/utils/quickInjectController"
import { loadQuickInjectRuntimeConfig } from "@/entrypoints/content/utils/quickInject"

vi.mock("#imports", () => ({
  browser: { storage: { onChanged: { addListener: vi.fn() } } },
}))
vi.mock("@/utils/i18n", () => ({ t: (key: string) => key }))
vi.mock("@/entrypoints/content/utils/quickInject", () => ({
  loadQuickInjectRuntimeConfig: vi.fn(),
}))

it("shows the button when the page focused a field before config was ready", async () => {
  const field = document.createElement("textarea")
  document.body.appendChild(field)
  vi.spyOn(field, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 160, 40))
  vi.mocked(loadQuickInjectRuntimeConfig).mockResolvedValue({
    enabled: true, onFocus: false, mode: "overwrite",
    rule: { domain: "example.com", promptId: "prompt" },
  })
  const controller = new QuickInjectController()
  const ready = controller.start()
  field.focus()
  await ready

  const host = document.getElementById("quick-prompt-quick-inject-host")
  expect(host?.shadowRoot?.querySelector("button")?.style.display).toBe("inline-flex")
  controller.dispose()
  field.remove()
})
