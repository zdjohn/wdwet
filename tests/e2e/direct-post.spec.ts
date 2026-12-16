import { expect, request as playwrightRequest, test } from "@playwright/test";
import { admin } from "./support/admin";
import { freshEmail, signIn } from "./support/auth";

test(
  "S2.4 a setup action called by direct POST with no session is rejected and writes nothing",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    await signIn(page, freshEmail("direct-post"));
    await expect(page).toHaveURL(/\/setup$/);

    const captured = page.waitForRequest(
      (candidate) => candidate.method() === "POST" && candidate.headers()["next-action"] !== undefined,
    );
    const form = page.getByRole("form", { name: "Add a person" });
    await form.getByLabel("Name").fill("Captured");
    await form.getByRole("button", { name: "Add", exact: true }).click();
    const original = await captured;
    await expect(page.getByTestId("member-card").filter({ hasText: "Captured" })).toBeVisible();

    const intruderName = `Intruder ${Date.now()}`;
    const contentType = original.headers()["content-type"] ?? "";
    const body = (original.postData() ?? "").replace("Captured", intruderName);
    expect(body).toContain(intruderName);
    const headers = {
      "next-action": original.headers()["next-action"] ?? "",
      "content-type": contentType,
      accept: "text/x-component",
      origin: baseURL ?? "",
    };

    const anonymous = await playwrightRequest.newContext({ baseURL });
    const guarded = await anonymous.post("/setup", { headers, data: body, maxRedirects: 0 });
    expect(guarded.status()).toBe(307);
    expect(guarded.headers()["location"]).toMatch(/\/login$/);

    const elsewhere = await anonymous.post("/login", { headers, data: body, maxRedirects: 0 });
    expect(elsewhere.headers()["x-action-revalidated"]).toBeUndefined();
    expect(await elsewhere.text()).toBe("{}");
    await anonymous.dispose();

    const written = await admin.from("members").select("id").eq("name", intruderName);
    expect(written.error).toBeNull();
    expect(written.data).toEqual([]);
  },
);
