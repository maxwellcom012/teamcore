import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const POSITIONS = ["GK", "RB", "CB", "CB", "LB", "CDM", "CM", "CAM", "RW", "ST", "LW"] as const;
const NAMES: [string, string][] = [
  ["Ahmed", "Hassan"],
  ["Mohamed", "Salah"],
  ["Omar", "Ali"],
  ["Youssef", "Ibrahim"],
  ["Mahmoud", "Fathi"],
  ["Kareem", "Nabil"],
  ["Hossam", "Adel"],
  ["Amr", "Zaki"],
  ["Tarek", "Said"],
  ["Islam", "Gamal"],
  ["Ziad", "Mostafa"],
];

export const seedDummyPlayers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: isAdmin } = await supabase.rpc("has_role", {
      _user_id: userId,
      _role_key: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const created: { email: string; jersey: number }[] = [];
    for (let i = 0; i < 11; i++) {
      const [first, last] = NAMES[i];
      const jersey = i + 1;
      const email = `player${jersey}.shabana@example.test`;

      const { data: userRes, error: uErr } = await supabaseAdmin.auth.admin.createUser({
        email,
        password: `Player${jersey}!Shabana`,
        email_confirm: true,
        user_metadata: { full_name: `${first} ${last}` },
      });
      if (uErr || !userRes?.user) {
        if (!String(uErr?.message ?? "").toLowerCase().includes("already")) {
          throw new Error(`createUser failed for ${email}: ${uErr?.message}`);
        }
        continue;
      }
      const uid = userRes.user.id;

      await supabaseAdmin
        .from("profiles")
        .update({ full_name: `${first} ${last}`, display_name: first, status: "active" })
        .eq("id", uid);

      const { error: pErr } = await supabaseAdmin.from("players").insert({
        profile_id: uid,
        first_name: first,
        last_name: last,
        display_name: first,
        jersey_number: jersey,
        primary_position: POSITIONS[i],
        preferred_foot: i % 3 === 0 ? "left" : "right",
        status: "active",
      });
      if (pErr) throw new Error(`insert player failed: ${pErr.message}`);

      created.push({ email, jersey });
    }
    return { created, count: created.length };
  });
