import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { afterEach, beforeEach, describe, it } from "node:test";

// "server-only" istnieje tylko w bundlerze Next, więc w testach Node podstawiamy za niego moduł wbudowany.
registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier === "server-only" ? "node:util" : specifier, context);
  },
});

const invite = {
  to: "admin@klub.test",
  fullName: "Anna Nowak",
  clubName: "Orzeł <Testowy>",
  roleLabel: "Administrator klubu",
  inviteUrl: "https://forma.test/reset-hasla?token_hash=abc&type=invite",
};

describe("sendStaffInviteEmail", () => {
  const originalFetch = globalThis.fetch;
  const originalEnv = { key: process.env.BREVO_API_KEY, sender: process.env.BREVO_SENDER_EMAIL };
  let requests: { url: string; body: { to: { email: string }[]; htmlContent: string; textContent: string } }[] = [];
  let status = 201;

  beforeEach(() => {
    requests = [];
    status = 201;
    process.env.BREVO_API_KEY = "test-key";
    process.env.BREVO_SENDER_EMAIL = "noreply@forma.test";
    globalThis.fetch = async (input, init) => {
      requests.push({ url: String(input), body: JSON.parse(String(init?.body)) });
      return Response.json({ messageId: "1", message: "odmowa" }, { status });
    };
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    for (const [name, value] of [
      ["BREVO_API_KEY", originalEnv.key],
      ["BREVO_SENDER_EMAIL", originalEnv.sender],
    ] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  it("zaproszenie administratora zawiera klub, rolę, link i ważność linku", async () => {
    const { sendStaffInviteEmail } = await import("@/lib/brevo");
    await sendStaffInviteEmail({ ...invite, invitedBy: "platform", validityLabel: "1 godzinę" });

    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, "https://api.brevo.com/v3/smtp/email");
    const { to, htmlContent, textContent } = requests[0].body;
    assert.equal(to[0].email, invite.to);
    for (const expected of [invite.clubName, invite.roleLabel, invite.inviteUrl, "Link jest ważny przez 1 godzinę"]) {
      assert.ok(textContent.includes(expected), `Brak w treści: ${expected}`);
    }
    assert.ok(htmlContent.includes("Orzeł &lt;Testowy&gt;"));
    assert.ok(!htmlContent.includes("<Testowy>"));
    assert.ok(htmlContent.includes("token_hash=abc&amp;type=invite"));
    assert.ok(htmlContent.includes("Link jest ważny przez 1 godzinę"));
    assert.ok(!textContent.includes("Administrator klubu zaprosił"));
  });

  it("zaproszenie sztabu zachowuje dotychczasową treść", async () => {
    const { sendStaffInviteEmail } = await import("@/lib/brevo");
    await sendStaffInviteEmail({ ...invite, roleLabel: "Trener" });

    const { htmlContent, textContent } = requests[0].body;
    assert.ok(textContent.includes(`Administrator klubu ${invite.clubName} zaprosił Cię do aplikacji FORMA w roli: Trener.`));
    assert.ok(htmlContent.includes("Administrator klubu zaprosił Cię do aplikacji FORMA w roli: <strong>Trener</strong>."));
    assert.ok(!textContent.includes("Link jest ważny"));
  });

  it("odmowa Brevo kończy się błędem", async () => {
    status = 401;
    const { sendStaffInviteEmail } = await import("@/lib/brevo");
    await assert.rejects(sendStaffInviteEmail(invite), /Brevo/);
  });
});
