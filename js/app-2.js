
    (function () {
      "use strict";

      // ================= KONFIGURASI SUPABASE CLOUD (TIDAK DIUBAH) =================
      const SUPABASE_URL = "https://affodfrwqlmwatvunndv.supabase.co";
      const SUPABASE_ANON_KEY = "sb_publishable_GnBdkVcKRkVZ8S6h1taV1Q_TsF4kAQP";
      const USERNAME_ALIAS_MAP = {
        "nicholas": "nicholas@glidertree.app"
      };
      const DEFAULT_USERNAME_DOMAIN = "glidertree.app";
      const STORAGE_KEY = "glider_tree_colony_v2";
      const GUIDE_DISMISSED_KEY = "glider_tree_guide_dismissed_v1";

      let sbClient = null;
      let currentUser = null;
      let cloudSaveTimer = null;

      const STANDARD_MORPHS = [
        "Classic Grey",
        "Leucistic",
        "Platinum",
        "Plat-Leu",
        "Mosaic",
        "Leu Mosaic",
        "Platinum Mosaic",
        "White Face",
        "White Face Blonde",
        "Cremino",
        "Cremino Mosaic",
        "Albino",
        "Black Beauty",
        "Caramel",
        "Caramel Albino",
        "Ringtail"
      ];

      const DEFAULT_PROFILE = {
        kennelName: "Tama Exotics",
        city: "Jakarta Selatan",
        whatsapp: ""
      };

      const DEFAULT_GLIDERS = [
        {
          id: "sg-1",
          name: "Induk Jantan 1 (Edit Saya)",
          sex: "Jantan",
          morph: "Classic Grey",
          het: "100% Het Leucistic",
          dob: "2024-05-10",
          adoptionDate: "2024-08-20",
          dod: "",
          sireId: "",
          damId: "",
          cage: "Kandang Pair 1",
          photoData: "",
          publicStatus: "private",
          adoptFee: "",
          weights: [],
          medicalLogs: [],
          notes: "Adopsi umur ~3 bulan — klik Edit untuk sesuaikan nama"
        }
      ];

      const state = {
        gliders: [],
        breedingLogs: [],
        profile: { ...DEFAULT_PROFILE },
        publicCatalog: [],
        isGuestCatalogMode: false,
        activeTab: "cards",
        colonyViewMode: "cards",
        genViewMode: "pedigree",
        showLegend: false,
        forceShowGuide: false,
        searchQuery: "",
        filterMorph: "ALL",
        filterCage: "ALL",
        filterSex: "ALL",
        filterStatus: "ALL",
        selectedGlobalId: "",
        simulatedMateId: "",
        hideRipGlobal: false,
        modalHets: [],
        sandbox: {
          morphA: "",
          customMorphA: "",
          hetsA: [],
          morphB: "",
          customMorphB: "",
          hetsB: []
        }
      };

      function escapeHTML(str) {
        if (str === null || str === undefined) return "";
        return String(str)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#39;");
      }

      function showToast(msg) {
        const toast = document.getElementById("toastBox");
        toast.textContent = msg;
        toast.classList.add("show");
        setTimeout(() => {
          toast.classList.remove("show");
        }, 2800);
      }

      function normalizeGliderRecord(item, idx = 0) {
        return {
          id: item.id || `sg-${Date.now()}-${idx}`,
          name: String(item.name || "Tanpa Nama"),
          sex: ["Jantan", "Betina", "Belum Diketahui"].includes(item.sex) ? item.sex : "Belum Diketahui",
          morph: String(item.morph || "Classic Grey"),
          het: String(item.het || "-"),
          dob: item.dob || "",
          adoptionDate: item.adoptionDate || "",
          dod: item.dod || "",
          sireId: item.sireId || "",
          damId: item.damId || "",
          cage: item.cage || "",
          photoData: item.photoData || "",
          publicStatus: (!item.dod && ["private", "available", "booked"].includes(item.publicStatus)) ? item.publicStatus : "private",
          adoptFee: item.adoptFee || "",
          weights: Array.isArray(item.weights) ? item.weights : [],
          medicalLogs: Array.isArray(item.medicalLogs) ? item.medicalLogs : [],
          notes: item.notes || "",
          arsip: !!item.arsip || /^Arsip Leluhur/.test(item.cage || ""),
          transferredTo: item.transferredTo || "",
          doneOut: Array.isArray(item.doneOut) ? item.doneOut : [],
          originId: item.originId || ""
        };
      }

      // Arsip = hanya rekam silsilah: leluhur dari transfer, atau glider yang sudah diadopsi orang lain
      function isArsip(g) { return !!(g && (g.arsip || g.transferredTo)); }
      function ownGliders() { return state.gliders.filter(g => !isArsip(g)); }

      // ================= KODE UNIK GLIDER (permanen, ikut terbawa saat transfer) =================
      const CODE_CHARS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
      const toCode = bytes => "GT-" + Array.from(bytes, b => CODE_CHARS[b % 32]).join("").replace(/(.{5})(.{5})/, "$1-$2");
      function newGliderCode() { return toCode(crypto.getRandomValues(new Uint8Array(10))); }

      // Data lama: kode dihitung dari identitasnya, agar salinan di akun lain mendapat kode yang sama
      function legacyGliderCode(g) {
        const text = [g.name.trim().toLowerCase(), g.sex, g.morph, g.dob, g.adoptionDate].join("|");
        let h = 2166136261;
        const bytes = [];
        for (let i = 0; i < 10; i++) {
          for (const ch of i + text) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
          bytes.push(h >>> 24);
        }
        return toCode(bytes);
      }

      function ensureGliderCodes() {
        const missing = state.gliders.filter(g => !g.originId);
        missing.forEach(g => { g.originId = legacyGliderCode(g); });
        return missing.length > 0;
      }

      // Gabungkan salinan hasil transfer (id "trf-") dengan data glider yang sama yang sudah ada
      function mergeReturnedCopies() {
        const keyOf = g => g.originId;
        const isCopy = g => String(g.id).startsWith("trf-");
        const kept = new Map(), idMap = new Map(), result = [];
        // Data asli didahulukan supaya ID-nya yang dipertahankan
        [...state.gliders].sort((a, b) => isCopy(a) - isCopy(b)).forEach(g => {
          const main = kept.get(keyOf(g));
          if (!main || !isCopy(g)) {
            if (!main) kept.set(keyOf(g), g);
            result.push(g);
            return;
          }
          idMap.set(g.id, main.id);
          main.sireId = main.sireId || g.sireId;
          main.damId = main.damId || g.damId;
          // Salinan aktif berarti glidernya kembali menjadi milik akun ini
          if (!isArsip(g) && isArsip(main)) {
            const { id, sireId, damId, doneOut, weights, medicalLogs, notes, adoptFee } = main;
            Object.assign(main, g, { id, sireId, damId, doneOut, weights, medicalLogs, notes, adoptFee, arsip: false, transferredTo: "" });
          }
        });
        if (!idMap.size) return false;
        result.forEach(g => {
          g.sireId = idMap.get(g.sireId) || g.sireId;
          g.damId = idMap.get(g.damId) || g.damId;
        });
        state.gliders = state.gliders.filter(g => !idMap.has(g.id));
        return true;
      }

      // Tandai glider yang transfernya sudah diterima. Hanya glider utama (urutan pertama), bukan induknya.
      async function syncTransferredOut() {
        const { data, error } = await sbClient
          .from("pedigree_transfers")
          .select("id, recipient_email, glider_bundle")
          .eq("sender_id", currentUser.id)
          .eq("status", "accepted");
        if (error) return console.warn("Status transfer:", error);
        let changed = false;
        data.forEach(t => {
          const g = getGliderById((t.glider_bundle[0] || {}).id);
          // Tiap transfer hanya diproses sekali, agar glider yang sudah kembali tidak diarsipkan lagi
          if (g && !g.doneOut.includes(t.id)) {
            g.doneOut.push(t.id);
            g.transferredTo = t.recipient_email;
            g.publicStatus = "private";
            changed = true;
            sbClient.from("pedigree_certificates").update({ is_active: false }).eq("glider_id", g.id)
              .then(r => r.error && console.warn("Cabut sertifikat:", r.error));
          }
        });
        if (ensureGliderCodes()) changed = true;
        if (mergeReturnedCopies()) changed = true;
        if (changed) await pushStateToCloud();
      }

      function parseHetString(hetStr) {
        if (!hetStr || hetStr.trim() === "-" || hetStr.trim() === "") return [];
        return hetStr
          .split(",")
          .map(s => s.trim())
          .filter(s => s && s !== "-");
      }

      function formatHetPillsHTML(hetStr) {
        const items = parseHetString(hetStr);
        if (items.length === 0) return "<span>-</span>";
        return `<div class="het-pill-list">${items.map(h => `<span class="het-pill">${escapeHTML(h)}</span>`).join("")}</div>`;
      }

      function setSyncStatus(status, text) {
        const badge = document.getElementById("cloudSyncBadge");
        const label = document.getElementById("cloudSyncText");
        if (!badge || !label) return;
        badge.className = "sync-badge " + status;
        label.textContent = text;
      }

      function getLocalCacheKey() {
        return currentUser ? `${STORAGE_KEY}_${currentUser.id}` : STORAGE_KEY;
      }

      function loadLocalBackup() {
        try {
          const rawUser = localStorage.getItem(getLocalCacheKey());
          const rawLegacy = localStorage.getItem("glider_tree_colony_v1");
          const raw = rawUser || rawLegacy;
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
              return {
                gliders: parsed.map((g, i) => normalizeGliderRecord(g, i)),
                breedingLogs: [],
                profile: { ...DEFAULT_PROFILE }
              };
            }
            if (parsed && Array.isArray(parsed.gliders)) {
              return {
                gliders: parsed.gliders.map((g, i) => normalizeGliderRecord(g, i)),
                breedingLogs: Array.isArray(parsed.breedingLogs) ? parsed.breedingLogs : [],
                profile: { ...DEFAULT_PROFILE, ...(parsed.profile || {}) }
              };
            }
          }
        } catch (err) {
          console.error("Gagal membaca cache lokal:", err);
        }
        return null;
      }

      async function loadStateFromCloud() {
        if (!sbClient || !currentUser) {
          const local = loadLocalBackup();
          state.gliders = local ? local.gliders : DEFAULT_GLIDERS.slice();
          state.breedingLogs = local ? local.breedingLogs : [];
          state.profile = local ? local.profile : { ...DEFAULT_PROFILE };
          return;
        }

        setSyncStatus("syncing", "Memuat Cloud...");
        try {
          const { data, error } = await sbClient
            .from("user_colonies")
            .select("gliders, colony_data")
            .eq("user_id", currentUser.id)
            .maybeSingle();

          if (error) throw error;

          const metaKennel = (currentUser.user_metadata && (currentUser.user_metadata.kennel_name || currentUser.user_metadata.full_name || currentUser.user_metadata.name)) || DEFAULT_PROFILE.kennelName;
          const metaWa = (currentUser.user_metadata && currentUser.user_metadata.whatsapp) || "";

          if (data) {
            const extra = (data.colony_data && typeof data.colony_data === "object") ? data.colony_data : {};
            const rawGliders = Array.isArray(data.gliders) && data.gliders.length > 0
              ? data.gliders
              : (Array.isArray(extra.gliders) ? extra.gliders : []);

            state.gliders = rawGliders.map((item, i) => normalizeGliderRecord(item, i));
            state.breedingLogs = Array.isArray(extra.breedingLogs) ? extra.breedingLogs : [];
            state.profile = {
              kennelName: (extra.profile && extra.profile.kennelName) || metaKennel,
              city: (extra.profile && extra.profile.city) || DEFAULT_PROFILE.city,
              whatsapp: (extra.profile && extra.profile.whatsapp) || metaWa,
              logo: (extra.profile && extra.profile.logo) || ""
            };

            saveLocalCacheOnly();
            setSyncStatus("synced", "Tersinkron");
          } else {
            const localExisting = loadLocalBackup();
            state.gliders = localExisting ? localExisting.gliders : DEFAULT_GLIDERS.slice();
            state.breedingLogs = localExisting ? localExisting.breedingLogs : [];
            state.profile = {
              kennelName: metaKennel,
              city: DEFAULT_PROFILE.city,
              whatsapp: metaWa
            };
            await pushStateToCloud();
          }

          await syncPublicCatalogEntries();
          await syncTransferredOut();
          refreshCertificates().catch(e => console.warn("Sertifikat:", e));
          watchSentTransfers();
          await fetchPublicCatalog();
          fetchInbox().then(rows => {
            if (rows.length) showToast(`Ada ${rows.length} transfer silsilah menunggu di Notifikasi (ikon lonceng).`);
          }).catch(err => console.warn("Inbox:", err));
          return true;
        } catch (err) {
          console.error("Cloud load error:", err);
          const fallback = loadLocalBackup();
          state.gliders = fallback ? fallback.gliders : DEFAULT_GLIDERS.slice();
          state.breedingLogs = fallback ? fallback.breedingLogs : [];
          state.profile = fallback ? fallback.profile : { ...DEFAULT_PROFILE };
          setSyncStatus("error", "Gagal Sync (Lokal)");
          showToast("Gagal memuat dari cloud, memakai cache lokal sementara.");
          return false;
        }
      }

      async function pushStateToCloud() {
        if (!sbClient || !currentUser) return;
        setSyncStatus("syncing", "Menyimpan...");
        try {
          const colonyPayload = {
            breedingLogs: state.breedingLogs,
            profile: state.profile
          };

          const { error } = await sbClient
            .from("user_colonies")
            .upsert({
              user_id: currentUser.id,
              gliders: state.gliders,
              colony_data: colonyPayload,
              updated_at: new Date().toISOString()
            }, { onConflict: "user_id" });

          if (error) throw error;

          await syncPublicCatalogEntries();
          refreshCertificates().catch(e => console.warn("Sertifikat:", e));
          setSyncStatus("synced", "Tersinkron");
          return true;
        } catch (err) {
          console.error("Cloud save error:", err);
          setSyncStatus("error", "Gagal Simpan Cloud");
          showToast("Gagal sinkron ke cloud! Cek koneksi atau SQL.");
          return false;
        }
      }

      async function syncPublicCatalogEntries() {
        if (!sbClient || !currentUser) return;
        try {
          const publicGliders = ownGliders().filter(g => !g.dod && (g.publicStatus === "available" || g.publicStatus === "booked"));
          const activeIds = publicGliders.map(g => g.id);

          const { data: existingRows } = await sbClient
            .from("public_catalog")
            .select("glider_id")
            .eq("owner_id", currentUser.id);

          if (Array.isArray(existingRows)) {
            const toDelete = existingRows
              .map(r => r.glider_id)
              .filter(gid => !activeIds.includes(gid));
            if (toDelete.length > 0) {
              await sbClient
                .from("public_catalog")
                .delete()
                .eq("owner_id", currentUser.id)
                .in("glider_id", toDelete);
            }
          }

          if (publicGliders.length > 0) {
            const upsertRows = publicGliders.map(g => {
              const sire = getGliderById(g.sireId);
              const dam = getGliderById(g.damId);
              return {
                owner_id: currentUser.id,
                glider_id: g.id,
                kennel_name: state.profile.kennelName || "Breeder GliderTree",
                city: state.profile.city || "",
                whatsapp: state.profile.whatsapp || "",
                glider_data: {
                  kennelLogo: state.profile.logo || "",
                  id: g.id,
                  name: g.name,
                  sex: g.sex,
                  morph: g.morph,
                  het: g.het,
                  dob: g.dob,
                  publicStatus: g.publicStatus,
                  adoptFee: g.adoptFee,
                  photoData: g.photoData,
                  notes: g.notes,
                  sireInfo: sire ? `${sire.name} (${sire.morph})` : "Luar / Tidak tercatat",
                  damInfo: dam ? `${dam.name} (${dam.morph})` : "Luar / Tidak tercatat"
                },
                updated_at: new Date().toISOString()
              };
            });

            await sbClient
              .from("public_catalog")
              .upsert(upsertRows, { onConflict: "owner_id,glider_id" });
          }
        } catch (err) {
          console.warn("Public catalog sync skipped:", err);
        }
      }

      async function fetchPublicCatalog() {
        if (!sbClient) return;
        try {
          const { data, error } = await sbClient
            .from("public_catalog")
            .select("*")
            .order("updated_at", { ascending: false });

          if (!error && Array.isArray(data)) {
            state.publicCatalog = data;
          }
        } catch (err) {
          console.warn("Gagal memuat katalog publik:", err);
        }
      }

      function saveLocalCacheOnly() {
        try {
          localStorage.setItem(getLocalCacheKey(), JSON.stringify({
            gliders: state.gliders,
            breedingLogs: state.breedingLogs,
            profile: state.profile
          }));
        } catch (err) {
          console.error("Local cache save error:", err);
        }
      }

      function saveState() {
        saveLocalCacheOnly();
        if (sbClient && currentUser) {
          clearTimeout(cloudSaveTimer);
          cloudSaveTimer = setTimeout(() => {
            pushStateToCloud();
          }, 300);
        }
      }

      function resolveLoginEmail(rawInput) {
        const clean = rawInput.trim().toLowerCase();
        if (!clean) return "";
        if (clean.includes("@")) return clean;
        if (USERNAME_ALIAS_MAP[clean]) return USERNAME_ALIAS_MAP[clean];
        return `${clean}@${DEFAULT_USERNAME_DOMAIN}`;
      }

      function extractDisplayUsername(email) {
        if (!email) return "";
        const lower = email.toLowerCase();
        for (const [uname, mappedEmail] of Object.entries(USERNAME_ALIAS_MAP)) {
          if (mappedEmail.toLowerCase() === lower) return uname;
        }
        return email.split("@")[0];
      }

      function unlockAppUI(user) {
        currentUser = user;
        state.isGuestCatalogMode = false;
        document.getElementById("authGate").classList.add("hidden");
        document.getElementById("appHeader").classList.remove("app-locked");
        document.getElementById("appMain").classList.remove("app-locked");
        document.getElementById("btnAddGlider").classList.remove("app-locked");
        document.getElementById("mainTabs").style.display = "flex";
        document.getElementById("statsStripWrapper").classList.remove("app-locked");
        document.getElementById("statsStripWrapper").style.display = "block";
        document.getElementById("statsContainer").style.display = "block";
        document.getElementById("sgHeroBanner").classList.remove("app-locked");
        document.getElementById("sgHeroBanner").style.display = "block";
        document.getElementById("appFooter").classList.remove("app-locked");

        document.getElementById("headerKennelBadge").style.display = "inline-block";
        document.getElementById("cloudSyncBadge").style.display = "inline-flex";
        document.getElementById("btnToggleGuide").style.display = "inline-flex";
        document.getElementById("btnOpenProfileModal").style.display = "flex";
        const divEl = document.querySelector("#accountDropdown .dropdown-divider");
        if (divEl) divEl.style.display = "block";

        const uname = extractDisplayUsername(user.email);
        document.getElementById("activeUserLabel").textContent = uname;
      }

      async function enterGuestCatalogMode() {
        state.isGuestCatalogMode = true;
        document.getElementById("authGate").classList.add("hidden");
        document.getElementById("appHeader").classList.remove("app-locked");
        document.getElementById("appMain").classList.remove("app-locked");
        document.getElementById("btnAddGlider").classList.add("app-locked");
        document.getElementById("mainTabs").style.display = "none";
        document.getElementById("statsStripWrapper").style.display = "none";
        document.getElementById("statsContainer").style.display = "none";
        document.getElementById("onboardingCard").style.display = "none";
        document.getElementById("reminderPanel").style.display = "none";
        document.getElementById("sgHeroBanner").style.display = "none";
        document.getElementById("appFooter").classList.remove("app-locked");

        document.getElementById("headerKennelBadge").style.display = "none";
        document.getElementById("cloudSyncBadge").style.display = "none";
        document.getElementById("btnToggleGuide").style.display = "none";
        document.getElementById("btnOpenProfileModal").style.display = "none";
        const divEl = document.querySelector("#accountDropdown .dropdown-divider");
        if (divEl) divEl.style.display = "none";

        document.getElementById("activeUserLabel").textContent = "Tamu Publik";
        document.getElementById("btnLogout").textContent = "🔑 Login Breeder";
        await fetchPublicCatalog();
        switchTab("catalog");
        renderPublicCatalog();
      }

      function lockAppUI() {
        currentUser = null;
        state.isGuestCatalogMode = false;
        state.gliders = [];
        state.breedingLogs = [];
        state.selectedGlobalId = "";
        state.simulatedMateId = "";
        document.getElementById("authGate").classList.remove("hidden");
        document.getElementById("appHeader").classList.add("app-locked");
        document.getElementById("sgHeroBanner").classList.add("app-locked");
        document.getElementById("statsStripWrapper").classList.add("app-locked");
        document.getElementById("appMain").classList.add("app-locked");
        document.getElementById("appFooter").classList.add("app-locked");
        document.getElementById("btnAddGlider").classList.add("app-locked");
        document.getElementById("authPassword").value = "";
      }

      // ================= ONBOARDING / PANDUAN MEMULAI =================
      function isGuideDismissed() {
        try {
          return localStorage.getItem(GUIDE_DISMISSED_KEY) === "1";
        } catch (e) {
          return false;
        }
      }

      function renderOnboardingGuide() {
        const card = document.getElementById("onboardingCard");
        if (!card || state.isGuestCatalogMode) {
          if (card) card.style.display = "none";
          return;
        }

        const isStarterColony = state.gliders.length === 0 ||
          (state.gliders.length === 1 && state.gliders[0].id === "sg-1");

        const shouldShow = state.forceShowGuide || (!isGuideDismissed() && isStarterColony);
        card.style.display = shouldShow ? "block" : "none";

        const hasRealGlider = state.gliders.length > 0 && !(state.gliders.length === 1 && state.gliders[0].id === "sg-1");
        const hasMultipleGliders = state.gliders.length >= 2;
        const hasBreedingOrCage = state.breedingLogs.length > 0 || state.gliders.some(g => g.cage && g.cage.trim() !== "");

        const s1 = document.getElementById("onboardStep1");
        const s2 = document.getElementById("onboardStep2");
        const s3 = document.getElementById("onboardStep3");

        s1.classList.toggle("is-done", hasRealGlider);
        document.getElementById("step1Badge").textContent = hasRealGlider ? "✓ Selesai" : "Langkah 1";

        s2.classList.toggle("is-done", hasMultipleGliders);
        document.getElementById("step2Badge").textContent = hasMultipleGliders ? "✓ Siap Dipakai" : "Langkah 2";

        s3.classList.toggle("is-done", hasBreedingOrCage);
        document.getElementById("step3Badge").textContent = hasBreedingOrCage ? "✓ Aktif" : "Langkah 3";
      }

      function formatDateID(dateStr) {
        if (!dateStr) return "-";
        const parts = dateStr.split("-");
        if (parts.length !== 3) return dateStr;
        const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
        const mIdx = parseInt(parts[1], 10) - 1;
        return `${parseInt(parts[2], 10)} ${months[mIdx] || parts[1]} ${parts[0]}`;
      }

      function addDaysToDateStr(dateStr, daysToAdd) {
        if (!dateStr) return "";
        const d = new Date(dateStr + "T00:00:00");
        if (isNaN(d.getTime())) return "";
        d.setDate(d.getDate() + daysToAdd);
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const dd = String(d.getDate()).padStart(2, "0");
        return `${yyyy}-${mm}-${dd}`;
      }

      function getDaysDiffFromToday(targetDateStr) {
        if (!targetDateStr) return null;
        const target = new Date(targetDateStr + "T00:00:00");
        if (isNaN(target.getTime())) return null;
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      }

      function getAgeInMonths(glider) {
        if (!glider) return null;
        const refStr = glider.dob || glider.adoptionDate;
        if (!refStr) return null;
        const start = new Date(refStr);
        const end = glider.dod ? new Date(glider.dod) : new Date();
        if (isNaN(start.getTime()) || isNaN(end.getTime())) return null;
        let months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
        if (end.getDate() < start.getDate()) months -= 0.5;
        return Math.max(0, Math.round(months * 10) / 10);
      }

      function calculateDurationText(startStr, endStr) {
        if (!startStr) return "";
        const start = new Date(startStr);
        const end = endStr ? new Date(endStr) : new Date();
        if (isNaN(start.getTime()) || isNaN(end.getTime())) return "";
        let months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
        if (end.getDate() < start.getDate()) months--;
        if (months < 0) return "0 bln";
        const yrs = Math.floor(months / 12);
        const remMonths = months % 12;
        if (yrs > 0 && remMonths > 0) return `${yrs} thn ${remMonths} bln`;
        if (yrs > 0) return `${yrs} thn`;
        return `${remMonths} bln`;
      }

      function getDaysUntilNextAnniversary(dateStr) {
        if (!dateStr) return null;
        const parts = dateStr.split("-");
        if (parts.length !== 3) return null;
        const origYear = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);

        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        let nextDate = new Date(today.getFullYear(), month, day);
        if (nextDate < today) {
          nextDate = new Date(today.getFullYear() + 1, month, day);
        }
        const diffMs = nextDate.getTime() - today.getTime();
        const daysLeft = Math.round(diffMs / (1000 * 60 * 60 * 24));
        const yearsCount = nextDate.getFullYear() - origYear;
        return { daysLeft, yearsCount, nextDateStr: formatDateID(dateStr) };
      }

      function analyzeCages() {
        const cageMap = new Map();
        ownGliders().filter(g => !g.dod).forEach(g => {
          const cname = (g.cage && g.cage.trim()) ? g.cage.trim() : "Belum Ditempatkan";
          if (!cageMap.has(cname)) cageMap.set(cname, []);
          cageMap.get(cname).push(g);
        });

        const results = [];
        cageMap.forEach((members, cageName) => {
          const warnings = [];
          if (cageName !== "Belum Ditempatkan" && members.length > 1) {
            const males = members.filter(m => m.sex === "Jantan");
            const females = members.filter(m => m.sex === "Betina");

            males.forEach(m => {
              females.forEach(f => {
                const kin = evaluateKinship(m.id, f.id);
                if (kin.related) {
                  warnings.push(`Risiko Inbreeding: ${m.name} (♂) & ${f.name} (♀) sedarah (${kin.label})`);
                }
                const ageM = getAgeInMonths(m);
                const ageF = getAgeInMonths(f);
                if ((ageM !== null && ageM >= 4 && ageM < 7) || (ageF !== null && ageF >= 4 && ageF < 7)) {
                  warnings.push(`Perhatian Umur Muda: ${m.name} & ${f.name} sudah masuk usia pubertas dini (<7 bln) di satu kandang`);
                }
              });
            });
          }
          results.push({ cageName, members, warnings });
        });

        return results.sort((a, b) => {
          if (a.cageName === "Belum Ditempatkan") return 1;
          if (b.cageName === "Belum Ditempatkan") return -1;
          return a.cageName.localeCompare(b.cageName);
        });
      }

      function renderReminders() {
        const panel = document.getElementById("reminderPanel");
        const grid = document.getElementById("reminderGrid");
        const events = [];

        const cageAnalysis = analyzeCages();
        cageAnalysis.forEach(c => {
          c.warnings.forEach(w => {
            events.push({
              type: "cage-warn",
              daysLeft: -1,
              cageName: c.cageName,
              text: w
            });
          });
        });

        state.breedingLogs.filter(b => b.status !== "completed").forEach(b => {
          const sire = getGliderById(b.sireId);
          const dam = getGliderById(b.damId);
          const pairLabel = `${sire ? sire.name : "Pejantan"} × ${dam ? dam.name : "Betina"}`;
          const estOop = b.eventType === "ip" ? addDaysToDateStr(b.eventDate, 65) : addDaysToDateStr(b.eventDate, 81);
          const daysOop = getDaysDiffFromToday(estOop);
          if (daysOop !== null && daysOop >= -5 && daysOop <= 30) {
            events.push({
              type: "breeding",
              daysLeft: Math.max(0, daysOop),
              rawDiff: daysOop,
              pairLabel,
              estOop
            });
          }
        });

        ownGliders().forEach(g => {
          if (!g.dod) {
            const hasAdopt = Boolean(g.adoptionDate && g.adoptionDate.trim() !== "");
            const refDate = hasAdopt ? g.adoptionDate : g.dob;
            if (refDate) {
              const info = getDaysUntilNextAnniversary(refDate);
              if (info && info.daysLeft <= 30 && info.yearsCount >= 0) {
                events.push({
                  type: "birthday",
                  daysLeft: info.daysLeft,
                  yearsCount: info.yearsCount,
                  glider: g,
                  isAdoptBased: hasAdopt,
                  refDate: refDate
                });
              }
            }
          }

          if (g.dod) {
            const info = getDaysUntilNextAnniversary(g.dod);
            if (info && info.daysLeft <= 30 && info.yearsCount >= 1) {
              events.push({
                type: "memorial",
                daysLeft: info.daysLeft,
                yearsCount: info.yearsCount,
                glider: g,
                refDate: g.dod
              });
            }
          }
        });

        events.sort((a, b) => a.daysLeft - b.daysLeft);

        if (events.length === 0) {
          panel.style.display = "none";
          return;
        }

        panel.style.display = "block";
        grid.innerHTML = events.map(ev => {
          if (ev.type === "cage-warn") {
            return `
              <div class="reminder-item type-cage-warn">
                <div class="reminder-top">
                  <span class="reminder-title">⚠️ ${escapeHTML(ev.cageName)}</span>
                  <span class="reminder-badge badge-cage-danger">PISAHKAN</span>
                </div>
                <div class="reminder-sub">${escapeHTML(ev.text)}</div>
              </div>
            `;
          }
          if (ev.type === "breeding") {
            const isToday = ev.rawDiff <= 0;
            const badgeText = ev.rawDiff < 0 ? `Lewat ${Math.abs(ev.rawDiff)} hr` : (ev.rawDiff === 0 ? "ESTIMASI HARI INI!" : `${ev.rawDiff} hari lagi`);
            return `
              <div class="reminder-item type-breeding ${isToday ? "is-today" : ""}">
                <div class="reminder-top">
                  <span class="reminder-title">🍼 Estimasi OOP: ${escapeHTML(ev.pairLabel)}</span>
                  <span class="reminder-badge ${isToday ? "badge-breed-today" : "badge-breed-soon"}">${badgeText}</span>
                </div>
                <div class="reminder-sub">Perkiraan joey keluar kantong sekitar <strong>${formatDateID(ev.estOop)}</strong></div>
              </div>
            `;
          }
          const isToday = ev.daysLeft === 0;
          if (ev.type === "birthday") {
            const badgeText = isToday ? "HARI INI!" : `${ev.daysLeft} hari lagi`;
            const badgeCls = isToday ? "badge-bday-today" : "badge-bday-soon";
            const basisLabel = ev.isAdoptBased
              ? `Anniversary Adopsi ke-${ev.yearsCount} (${formatDateID(ev.refDate)})`
              : `Ulang Tahun (OOP) ke-${ev.yearsCount} (${formatDateID(ev.refDate)})`;
            return `
              <div class="reminder-item type-birthday ${isToday ? "is-today" : ""}">
                <div class="reminder-top">
                  <span class="reminder-title">🎂 ${escapeHTML(ev.glider.name)}</span>
                  <span class="reminder-badge ${badgeCls}">${badgeText}</span>
                </div>
                <div class="reminder-sub">${basisLabel}</div>
              </div>
            `;
          } else {
            const badgeText = isToday ? "HARI INI" : `${ev.daysLeft} hari lagi`;
            const badgeCls = isToday ? "badge-rip-today" : "badge-rip-soon";
            return `
              <div class="reminder-item type-memorial ${isToday ? "is-today" : ""}">
                <div class="reminder-top">
                  <span class="reminder-title">🕊️ Mengenang ${escapeHTML(ev.glider.name)}</span>
                  <span class="reminder-badge ${badgeCls}">${badgeText}</span>
                </div>
                <div class="reminder-sub">Peringatan ke-${ev.yearsCount} tahun kepergian (${formatDateID(ev.refDate)})</div>
              </div>
            `;
          }
        }).join("");
      }

      function getGliderById(id) {
        if (!id) return null;
        return state.gliders.find(g => g.id === id) || null;
      }

      function getChildren(parentId) {
        return state.gliders.filter(g => g.sireId === parentId || g.damId === parentId);
      }

      function getGenerationLevel(gliderId, visited = new Set()) {
        if (!gliderId || visited.has(gliderId)) return 0;
        visited.add(gliderId);
        const g = getGliderById(gliderId);
        if (!g) return 0;
        const sireGen = g.sireId ? getGenerationLevel(g.sireId, new Set(visited)) + 1 : 0;
        const damGen = g.damId ? getGenerationLevel(g.damId, new Set(visited)) + 1 : 0;
        return Math.max(sireGen, damGen);
      }

      function getAncestorsMap(gliderId, dist = 1, map = new Map()) {
        const g = getGliderById(gliderId);
        if (!g) return map;
        [g.sireId, g.damId].forEach(pid => {
          if (pid && (!map.has(pid) || map.get(pid) > dist)) {
            map.set(pid, dist);
            getAncestorsMap(pid, dist + 1, map);
          }
        });
        return map;
      }

      function getDescendantsSet(gliderId, set = new Set()) {
        const kids = getChildren(gliderId);
        kids.forEach(k => {
          if (!set.has(k.id)) {
            set.add(k.id);
            getDescendantsSet(k.id, set);
          }
        });
        return set;
      }

      function evaluateKinship(idA, idB) {
        if (!idA || !idB || idA === idB) {
          return { related: true, label: "Individu yang sama" };
        }
        const a = getGliderById(idA);
        const b = getGliderById(idB);
        if (!a || !b) return { related: false, label: "Tidak Sedarah (Outcross)" };

        if (a.sireId === b.id || a.damId === b.id) {
          return { related: true, label: "Anak dari kandidat ini (Inbreeding)" };
        }
        if (b.sireId === a.id || b.damId === a.id) {
          return { related: true, label: "Induk dari kandidat ini (Inbreeding)" };
        }

        const ancA = getAncestorsMap(idA);
        const ancB = getAncestorsMap(idB);

        if (ancA.has(idB)) {
          return { related: true, label: `Leluhur langsung (${ancA.get(idB)} generasi di atas)` };
        }
        if (ancB.has(idA)) {
          return { related: true, label: `Keturunan langsung (${ancB.get(idA)} generasi di bawah)` };
        }

        const sharedAncestors = [];
        ancA.forEach((distA, ancId) => {
          if (ancB.has(ancId)) {
            const ancObj = getGliderById(ancId);
            sharedAncestors.push({
              name: ancObj ? ancObj.name : ancId,
              distA,
              distB: ancB.get(ancId)
            });
          }
        });

        if (sharedAncestors.length > 0) {
          sharedAncestors.sort((x, y) => (x.distA + x.distB) - (y.distA + y.distB));
          const closest = sharedAncestors[0];
          if (closest.distA === 1 && closest.distB === 1) {
            const isFullSib = (a.sireId && a.sireId === b.sireId) && (a.damId && a.damId === b.damId);
            return {
              related: true,
              label: isFullSib
                ? "Saudara Kandung (Full Sibling)"
                : `Saudara Tiri (1 induk sama: ${closest.name})`
            };
          }
          return {
            related: true,
            label: `Satu garis darah via ${closest.name} (jarak ${closest.distA} & ${closest.distB} gen)`
          };
        }

        return { related: false, label: "Aman / Tidak Sedarah (Outcross)" };
      }

      function evaluateAgeCompatibility(gliderA, gliderB) {
        const ageA = getAgeInMonths(gliderA);
        const ageB = getAgeInMonths(gliderB);

        if (ageA === null || ageB === null) {
          return {
            status: "unknown",
            diffMonths: null,
            ageAText: ageA !== null ? `${Math.round(ageA)} bln` : "Tgl lahir kosong",
            ageBText: ageB !== null ? `${Math.round(ageB)} bln` : "Tgl lahir kosong",
            note: "Data tanggal lahir belum lengkap untuk hitung selisih umur"
          };
        }

        const diff = Math.abs(ageA - ageB);
        const minReady = 7;

        if (ageA < minReady || ageB < minReady) {
          const youngName = ageA < minReady ? gliderA.name : gliderB.name;
          const youngAge = Math.round(Math.min(ageA, ageB));
          return {
            status: "immature",
            diffMonths: Math.round(diff),
            ageAText: `${Math.round(ageA)} bln`,
            ageBText: `${Math.round(ageB)} bln`,
            note: `${youngName} masih terlalu muda (${youngAge} bln, tunggu ≥ 7-8 bln) • Selisih ${Math.round(diff)} bln`
          };
        }

        if (diff > 18) {
          return {
            status: "gap",
            diffMonths: Math.round(diff),
            ageAText: `${Math.round(ageA)} bln`,
            ageBText: `${Math.round(ageB)} bln`,
            note: `Selisih umur terlalu jauh (${Math.round(diff)} bln) — butuh penjodohan bertahap`
          };
        }

        if (diff > 10) {
          return {
            status: "moderate",
            diffMonths: Math.round(diff),
            ageAText: `${Math.round(ageA)} bln`,
            ageBText: `${Math.round(ageB)} bln`,
            note: `Selisih umur sedang (${Math.round(diff)} bln) — masih cukup ideal`
          };
        }

        return {
          status: "ideal",
          diffMonths: Math.round(diff),
          ageAText: `${Math.round(ageA)} bln`,
          ageBText: `${Math.round(ageB)} bln`,
          note: `Umur sangat sepadan (selisih ${Math.round(diff)} bln) & keduanya sudah matang`
        };
      }

      // =========================================================================
      // EXACT SUGAR GLIDER GENETICS ENGINE
      // =========================================================================
      const KNOWN_REC_GENES = [
        { key: "crem", label: "Cremino", aliases: ["cremino", "crem"] },
        { key: "alb", label: "Albino", aliases: ["albino", "alb"] },
        { key: "car", label: "Caramel", aliases: ["caramel", "car"] },
        { key: "bb", label: "Black Beauty", aliases: ["black beauty", "bb"] }
      ];

      const KNOWN_DOM_GENES = [
        { key: "mos", label: "Mosaic", aliases: ["mosaic", "mos"] },
        { key: "wf", label: "White Face", aliases: ["white face", "wf"] },
        { key: "rt", label: "Ringtail", aliases: ["ringtail", "rt"] }
      ];

      function normalizeGeneName(rawName) {
        const clean = rawName.trim().toLowerCase();
        if (clean === "leu" || clean.includes("leucistic")) return { type: "leu_plat", allele: "L", label: "Leucistic" };
        if (clean === "plat" || clean.includes("platinum")) return { type: "leu_plat", allele: "P", label: "Platinum" };
        for (const g of KNOWN_REC_GENES) {
          if (g.aliases.some(a => clean === a || clean.includes(a))) {
            return { type: "rec", key: g.key, label: g.label };
          }
        }
        for (const g of KNOWN_DOM_GENES) {
          if (g.aliases.some(a => clean === a || clean.includes(a))) {
            return { type: "dom", key: g.key, label: g.label };
          }
        }
        const titleCased = rawName.trim().replace(/\b\w/g, ch => ch.toUpperCase());
        return { type: "rec", key: "custom_" + clean.replace(/[^a-z0-9]/g, "_"), label: titleCased };
      }

      function getExactGenotypeProfile(glider, visited = new Set()) {
        if (!glider || (glider.id && visited.has(glider.id))) {
          return {
            leuPlat: { NN: 1, NL: 0, NP: 0, LL: 0, PP: 0, PL: 0 },
            rec: {},
            dom: {},
            inferredFromParents: false
          };
        }
        if (glider.id) visited.add(glider.id);

        const m = (glider.morph || "").toLowerCase();
        const h = (glider.het || "").toLowerCase();

        let hasExplicitLeuPlat = false;
        let lp = { NN: 1, NL: 0, NP: 0, LL: 0, PP: 0, PL: 0 };

        if (m.includes("plat-leu") || (m.includes("platinum") && m.includes("leucistic"))) {
          lp = { NN: 0, NL: 0, NP: 0, LL: 0, PP: 0, PL: 1 };
          hasExplicitLeuPlat = true;
        } else if (m.includes("platinum")) {
          if (h.includes("leucistic") || h.includes("leu")) {
            lp = { NN: 0, NL: 0, NP: 0, LL: 0, PP: 0, PL: 1 };
          } else {
            lp = { NN: 0, NL: 0, NP: 0, LL: 0, PP: 1, PL: 0 };
          }
          hasExplicitLeuPlat = true;
        } else if (m.includes("leucistic") || /\bleu\b/.test(m)) {
          lp = { NN: 0, NL: 0, NP: 0, LL: 1, PP: 0, PL: 0 };
          hasExplicitLeuPlat = true;
        }

        const hetParts = parseHetString(glider.het);
        let leuHetProb = 0;
        let platHetProb = 0;

        const rec = {};
        const dom = {};

        KNOWN_REC_GENES.forEach(g => {
          rec[g.key] = { label: g.label, NN: 1, Nn: 0, nn: 0, explicit: false };
        });
        KNOWN_DOM_GENES.forEach(g => {
          dom[g.key] = { label: g.label, dd: 1, Dd: 0, DD: 0, explicit: false };
        });

        if (m.includes("cremino")) {
          rec.crem = { label: "Cremino", NN: 0, Nn: 0, nn: 1, explicit: true };
        }
        if (m.includes("caramel albino")) {
          rec.car = { label: "Caramel", NN: 0, Nn: 0, nn: 1, explicit: true };
          rec.alb = { label: "Albino", NN: 0, Nn: 0, nn: 1, explicit: true };
        } else {
          if (m.includes("albino")) rec.alb = { label: "Albino", NN: 0, Nn: 0, nn: 1, explicit: true };
          if (m.includes("caramel")) rec.car = { label: "Caramel", NN: 0, Nn: 0, nn: 1, explicit: true };
        }
        if (m.includes("black beauty")) {
          rec.bb = { label: "Black Beauty", NN: 0, Nn: 0, nn: 1, explicit: true };
        }

        if (m.includes("mosaic")) dom.mos = { label: "Mosaic", dd: 0, Dd: 1, DD: 0, explicit: true };
        if (m.includes("white face") || /\bwf\b/.test(m)) dom.wf = { label: "White Face", dd: 0, Dd: 1, DD: 0, explicit: true };
        if (m.includes("ringtail")) dom.rt = { label: "Ringtail", dd: 0, Dd: 1, DD: 0, explicit: true };

        const knownWords = [
          "classic", "grey", "leucistic", "leu", "platinum", "plat", "plat-leu",
          "mosaic", "white", "face", "wf", "blonde", "cremino", "albino",
          "black", "beauty", "caramel", "ringtail", "normal"
        ];
        const morphTokens = (glider.morph || "").trim().split(/[\s/+]+/).filter(Boolean);
        const residualWords = morphTokens.filter(w => !knownWords.includes(w.toLowerCase()));
        if (residualWords.length > 0) {
          const customLabel = residualWords.join(" ").replace(/\b\w/g, ch => ch.toUpperCase());
          const lowerLabel = customLabel.toLowerCase();
          const regE = (window.GT_MORPH_REG || {})[lowerLabel];
          const mode = regE ? regE.mode : (glider.customMode || "dom");
          if (mode === "rec") {
            rec["custom_" + lowerLabel.replace(/[^a-z0-9]/g, "_")] = { label: customLabel, NN: 0, Nn: 0, nn: 1, explicit: true };
          } else {
            const customKey = "custom_vis_" + lowerLabel.replace(/[^a-z0-9]/g, "_");
            dom[customKey] = { label: customLabel, dd: 0, Dd: 1, DD: 0, explicit: true };
          }
        }

        hetParts.forEach(rawTag => {
          const lower = rawTag.toLowerCase();
          let carrierProb = 1.0;
          if (lower.includes("66%")) carrierProb = 2 / 3;
          else if (lower.includes("50%")) carrierProb = 0.5;
          else if (lower.includes("33%")) carrierProb = 1 / 3;
          else if (lower.includes("25%")) carrierProb = 0.25;

          const geneRaw = rawTag.replace(/^.*?\bhet\b\s*/i, "").trim();
          if (!geneRaw) return;
          const norm = normalizeGeneName(geneRaw);

          if (norm.type === "leu_plat") {
            hasExplicitLeuPlat = true;
            if (norm.allele === "L") leuHetProb = Math.max(leuHetProb, carrierProb);
            if (norm.allele === "P") platHetProb = Math.max(platHetProb, carrierProb);
          } else if (norm.type === "rec") {
            if (!rec[norm.key]) {
              rec[norm.key] = { label: norm.label, NN: 1, Nn: 0, nn: 0, explicit: true };
            }
            if (rec[norm.key].nn < 1) {
              rec[norm.key] = {
                label: norm.label,
                NN: Math.max(0, 1 - carrierProb),
                Nn: carrierProb,
                nn: 0,
                explicit: true
              };
            }
          } else if (norm.type === "dom") {
            if (!dom[norm.key]) {
              dom[norm.key] = { label: norm.label, dd: 1, Dd: 0, DD: 0, explicit: true };
            }
            if (dom[norm.key].Dd === 0 && dom[norm.key].DD === 0) {
              dom[norm.key] = {
                label: norm.label,
                dd: Math.max(0, 1 - carrierProb),
                Dd: carrierProb,
                DD: 0,
                explicit: true
              };
            }
          }
        });

        if (lp.LL === 0 && lp.PP === 0 && lp.PL === 0 && (leuHetProb > 0 || platHetProb > 0)) {
          if (leuHetProb === 1 && platHetProb === 1) {
            lp = { NN: 0, NL: 0, NP: 0, LL: 0, PP: 0, PL: 1 };
          } else {
            const sumP = leuHetProb + platHetProb;
            if (sumP <= 1.0001) {
              lp = {
                NN: Math.max(0, 1 - sumP),
                NL: leuHetProb,
                NP: platHetProb,
                LL: 0,
                PP: 0,
                PL: 0
              };
            } else {
              lp = {
                NN: 0,
                NL: leuHetProb / sumP,
                NP: platHetProb / sumP,
                LL: 0,
                PP: 0,
                PL: 0
              };
            }
          }
        }

        let inferredFromParents = false;
        const sire = getGliderById(glider.sireId);
        const dam = getGliderById(glider.damId);

        if ((sire || dam) && hetParts.length === 0) {
          const pSire = sire ? getExactGenotypeProfile(sire, new Set(visited)) : null;
          const pDam = dam ? getExactGenotypeProfile(dam, new Set(visited)) : null;

          if (!hasExplicitLeuPlat && pSire && pDam) {
            const gamS = getLeuPlatGametes(pSire.leuPlat);
            const gamD = getLeuPlatGametes(pDam.leuPlat);
            const rawDist = combineLeuPlatGametes(gamS, gamD);
            const nonVisSum = rawDist.NN + rawDist.NL + rawDist.NP;
            if (nonVisSum > 0 && (rawDist.NL > 0 || rawDist.NP > 0)) {
              lp = {
                NN: rawDist.NN / nonVisSum,
                NL: rawDist.NL / nonVisSum,
                NP: rawDist.NP / nonVisSum,
                LL: 0,
                PP: 0,
                PL: 0
              };
              inferredFromParents = true;
            }
          }

          if (pSire && pDam) {
            const allRecKeys = new Set([...Object.keys(pSire.rec), ...Object.keys(pDam.rec)]);
            allRecKeys.forEach(k => {
              if (rec[k] && rec[k].explicit) return;
              const rS = pSire.rec[k] || { label: (pDam.rec[k] && pDam.rec[k].label) || k, NN: 1, Nn: 0, nn: 0 };
              const rD = pDam.rec[k] || { label: rS.label, NN: 1, Nn: 0, nn: 0 };
              const rawRec = combineRecGenotypes(rS, rD);
              const nonVis = rawRec.NN + rawRec.Nn;
              if (nonVis > 0 && rawRec.Nn > 0) {
                rec[k] = {
                  label: rS.label,
                  NN: rawRec.NN / nonVis,
                  Nn: rawRec.Nn / nonVis,
                  nn: 0,
                  explicit: false
                };
                inferredFromParents = true;
              }
            });
          }
        }

        return { leuPlat: lp, rec, dom, inferredFromParents };
      }

      function getLeuPlatGametes(lp) {
        return {
          N: lp.NN + 0.5 * lp.NL + 0.5 * lp.NP,
          L: lp.LL + 0.5 * lp.NL + 0.5 * lp.PL,
          P: lp.PP + 0.5 * lp.NP + 0.5 * lp.PL
        };
      }

      function combineLeuPlatGametes(gA, gB) {
        return {
          NN: gA.N * gB.N,
          NL: gA.N * gB.L + gA.L * gB.N,
          NP: gA.N * gB.P + gA.P * gB.N,
          LL: gA.L * gB.L,
          PP: gA.P * gB.P,
          PL: gA.P * gB.L + gA.L * gB.P
        };
      }

      function combineRecGenotypes(rA, rB) {
        const gA_N = rA.NN + 0.5 * rA.Nn;
        const gA_n = rA.nn + 0.5 * rA.Nn;
        const gB_N = rB.NN + 0.5 * rB.Nn;
        const gB_n = rB.nn + 0.5 * rB.Nn;
        return {
          label: rA.label || rB.label,
          NN: gA_N * gB_N,
          Nn: gA_N * gB_n + gA_n * gB_N,
          nn: gA_n * gB_n
        };
      }

      function combineDomGenotypes(dA, dB) {
        const gA_d = dA.dd + 0.5 * dA.Dd;
        const gA_D = dA.DD + 0.5 * dA.Dd;
        const gB_d = dB.dd + 0.5 * dB.Dd;
        const gB_D = dB.DD + 0.5 * dB.Dd;
        return {
          label: dA.label || dB.label,
          dd: gA_d * gB_d,
          Dd: gA_d * gB_D + gA_D * gB_d,
          DD: gA_D * gB_D
        };
      }

      function formatExactHetLabel(carrierConditionalProb, geneLabel) {
        if (carrierConditionalProb <= 0.005) return "";
        const pct = Math.round(carrierConditionalProb * 100);
        if (pct >= 99) return `100% Het ${geneLabel}`;
        if (pct >= 65 && pct <= 68) return `66% Het ${geneLabel}`;
        if (pct >= 49 && pct <= 51) return `50% Het ${geneLabel}`;
        if (pct >= 32 && pct <= 35) return `33% Het ${geneLabel}`;
        if (pct >= 24 && pct <= 26) return `25% Het ${geneLabel}`;
        return `${pct}% Het ${geneLabel}`;
      }

      function simulateOffspringGenetics(gliderA, gliderB) {
        const profA = getExactGenotypeProfile(gliderA);
        const profB = getExactGenotypeProfile(gliderB);

        const childLP = combineLeuPlatGametes(
          getLeuPlatGametes(profA.leuPlat),
          getLeuPlatGametes(profB.leuPlat)
        );

        const lpBuckets = [];
        if (childLP.LL > 0.0001) {
          lpBuckets.push({ prob: childLP.LL, morphs: ["Leucistic"], hets: [], isFullWhite: true, note: "" });
        }
        if (childLP.PP > 0.0001) {
          lpBuckets.push({ prob: childLP.PP, morphs: ["Platinum"], hets: [], isFullWhite: true, note: "" });
        }
        if (childLP.PL > 0.0001) {
          lpBuckets.push({
            prob: childLP.PL,
            morphs: ["Plat-Leu"],
            hets: ["100% Het Leucistic"],
            isFullWhite: true,
            note: "Visual Platinum yang membawa 1 alel Leucistic (alelik)"
          });
        }

        const nonVisLP = childLP.NN + childLP.NL + childLP.NP;
        if (nonVisLP > 0.0001) {
          const condNL = childLP.NL / nonVisLP;
          const condNP = childLP.NP / nonVisLP;
          const hets = [];
          const hLeu = formatExactHetLabel(condNL, "Leucistic");
          const hPlat = formatExactHetLabel(condNP, "Platinum");
          if (hLeu) hets.push(hLeu);
          if (hPlat) hets.push(hPlat);
          lpBuckets.push({
            prob: nonVisLP,
            morphs: [],
            hets,
            isFullWhite: false,
            note: ""
          });
        }

        const allRecKeys = Array.from(new Set([...Object.keys(profA.rec), ...Object.keys(profB.rec)]));
        let states = lpBuckets;

        allRecKeys.forEach(k => {
          const rA = profA.rec[k] || { label: profB.rec[k].label, NN: 1, Nn: 0, nn: 0 };
          const rB = profB.rec[k] || { label: rA.label, NN: 1, Nn: 0, nn: 0 };
          const cRec = combineRecGenotypes(rA, rB);

          if (cRec.nn <= 0.0001 && cRec.Nn <= 0.0001) return;

          const buckets = [];
          if (cRec.nn > 0.0001) {
            buckets.push({
              prob: cRec.nn,
              addMorph: cRec.label,
              addHet: "",
              isAlbinoLike: (k === "alb" || k === "crem")
            });
          }

          const nonVis = cRec.NN + cRec.Nn;
          if (nonVis > 0.0001) {
            const condCarrier = cRec.Nn / nonVis;
            const hetText = formatExactHetLabel(condCarrier, cRec.label);
            buckets.push({
              prob: nonVis,
              addMorph: "",
              addHet: hetText,
              isAlbinoLike: false
            });
          }

          const nextStates = [];
          states.forEach(st => {
            buckets.forEach(b => {
              const morphs = st.morphs.slice();
              const hets = st.hets.slice();
              if (b.addMorph) morphs.push(b.addMorph);
              if (b.addHet) hets.push(b.addHet);
              nextStates.push({
                prob: st.prob * b.prob,
                morphs,
                hets,
                isFullWhite: st.isFullWhite || b.isAlbinoLike,
                note: st.note
              });
            });
          });
          states = nextStates;
        });

        const allDomKeys = Array.from(new Set([...Object.keys(profA.dom), ...Object.keys(profB.dom)]));

        allDomKeys.forEach(k => {
          const dA = profA.dom[k] || { label: profB.dom[k].label, dd: 1, Dd: 0, DD: 0 };
          const dB = profB.dom[k] || { label: dA.label, dd: 1, Dd: 0, DD: 0 };
          const cDom = combineDomGenotypes(dA, dB);

          const pVisDom = cDom.Dd + cDom.DD;
          if (pVisDom <= 0.0001) return;

          const buckets = [
            { prob: pVisDom, hasDom: true, label: cDom.label },
            { prob: cDom.dd, hasDom: false, label: cDom.label }
          ].filter(b => b.prob > 0.0001);

          const nextStates = [];
          states.forEach(st => {
            buckets.forEach(b => {
              const morphs = st.morphs.slice();
              const hets = st.hets.slice();
              let note = st.note;

              if (b.hasDom) {
                if (st.isFullWhite && (k === "mos" || k === "wf")) {
                  const maskNote = `Potensi Masked ${b.label} (tertutup warna dasar terang)`;
                  note = note ? `${note} • ${maskNote}` : maskNote;
                } else {
                  morphs.push(b.label);
                }
              }

              nextStates.push({
                prob: st.prob * b.prob,
                morphs,
                hets,
                isFullWhite: st.isFullWhite,
                note
              });
            });
          });
          states = nextStates;
        });

        const grouped = new Map();

        states.forEach(st => {
          let morphName = st.morphs.length > 0 ? st.morphs.join(" ") : "Classic Grey";

          morphName = morphName
            .replace(/\bLeucistic Mosaic\b/g, "Leu Mosaic")
            .replace(/\bPlatinum Mosaic\b/g, "Platinum Mosaic")
            .replace(/\bPlat-Leu Mosaic\b/g, "Plat-Leu Mosaic")
            .replace(/\bWhite Face Mosaic\b/g, "White Face Mosaic")
            .replace(/\bCaramel Albino\b/g, "Caramel Albino");

          const hetStr = st.hets.length > 0 ? st.hets.join(", ") : "Non-Het";
          const key = `${morphName}|||${hetStr}|||${st.note}`;

          if (!grouped.has(key)) {
            grouped.set(key, {
              morph: morphName,
              het: hetStr,
              note: st.note,
              prob: 0
            });
          }
          grouped.get(key).prob += st.prob;
        });

        const results = Array.from(grouped.values())
          .map(item => ({
            morph: item.morph,
            het: item.het,
            note: item.note,
            pct: Math.round(item.prob * 10000) / 100
          }))
          .filter(item => item.pct >= 0.05)
          .sort((a, b) => b.pct - a.pct);

        return {
          outcomes: results,
          usedPedigreeInference: profA.inferredFromParents || profB.inferredFromParents
        };
      }

      function checkLinebreedingWarning(sireId, damId) {
        if (!sireId || !damId) return "";
        const res = evaluateKinship(sireId, damId);
        if (res.related) {
          return `Peringatan Inbreeding: ${res.label}.`;
        }
        return "";
      }

      function renderStats() {
        const total = ownGliders().length;
        const alive = ownGliders().filter(g => !g.dod).length;
        const males = ownGliders().filter(g => g.sex === "Jantan" && !g.dod).length;
        const females = ownGliders().filter(g => g.sex === "Betina" && !g.dod).length;
        const activeCages = new Set(ownGliders().filter(g => !g.dod && g.cage).map(g => g.cage.trim())).size;
        const activeIp = state.breedingLogs.filter(b => b.status !== "completed").length;

        const container = document.getElementById("statsContainer");
        container.innerHTML = `
          <div class="trust-metrics-grid">
            <div class="trust-metric-item">
              <div class="trust-icon-box">🐾</div>
              <div>
                <div class="trust-title">Total Koloni: <strong>${total} Ekor</strong></div>
                <div class="trust-sub">${alive} aktif hidup di kennel</div>
              </div>
            </div>
            <div class="trust-metric-item">
              <div class="trust-icon-box male-tint">♂♀</div>
              <div>
                <div class="trust-title"><strong>${males}</strong> Jantan • <strong>${females}</strong> Betina</div>
                <div class="trust-sub">Jantan dan betina di koloni</div>
              </div>
            </div>
            <div class="trust-metric-item">
              <div class="trust-icon-box">🏠</div>
              <div>
                <div class="trust-title"><strong>${activeCages}</strong> Kandang Aktif</div>
                <div class="trust-sub">Dicek otomatis biar tidak sedarah</div>
              </div>
            </div>
            <div class="trust-metric-item">
              <div class="trust-icon-box ip-tint">🍼</div>
              <div>
                <div class="trust-title"><strong>${activeIp}</strong> Siklus IP / OOP</div>
                <div class="trust-sub">Kalender bunting &amp; sapih</div>
              </div>
            </div>
          </div>
        `;
      }

      function syncMorphFilterOptions() {
        const select = document.getElementById("filterMorph");
        if (!select) return;
        const currentVal = state.filterMorph;
        const morphCounts = new Map();
        ownGliders().forEach(g => {
          const m = (g.morph || "").trim();
          if (m) morphCounts.set(m, (morphCounts.get(m) || 0) + 1);
        });
        const morphs = Array.from(morphCounts.keys()).sort((a, b) => a.localeCompare(b));
        if (currentVal !== "ALL" && !morphCounts.has(currentVal)) {
          state.filterMorph = "ALL";
        }
        select.innerHTML = `<option value="ALL">Semua Morph (${ownGliders().length})</option>` +
          morphs.map(m => `<option value="${escapeHTML(m)}" ${m === state.filterMorph ? "selected" : ""}>🧬 ${escapeHTML(m)} (${morphCounts.get(m)})</option>`).join("");
      }

      function syncCageFilterOptions() {
        const select = document.getElementById("filterCage");
        if (!select) return;
        const currentVal = state.filterCage;
        const cages = Array.from(new Set(ownGliders().map(g => (g.cage || "").trim()).filter(Boolean))).sort();
        select.innerHTML = `<option value="ALL">Semua Kandang</option>` +
          cages.map(c => `<option value="${escapeHTML(c)}" ${c === currentVal ? "selected" : ""}>🏠 ${escapeHTML(c)}</option>`).join("") +
          `<option value="UNASSIGNED" ${currentVal === "UNASSIGNED" ? "selected" : ""}>Belum Masuk Kandang</option>`;
      }

      function getFilteredGliders() {
        const q = state.searchQuery.trim().toLowerCase();
        return ownGliders().filter(g => {
          if (state.filterMorph !== "ALL" && (g.morph || "").trim() !== state.filterMorph) return false;
          if (state.filterSex !== "ALL" && g.sex !== state.filterSex) return false;
          if (state.filterStatus === "Hidup" && g.dod) return false;
          if (state.filterStatus === "Mati" && !g.dod) return false;
          if (state.filterCage !== "ALL") {
            const gCage = (g.cage || "").trim();
            if (state.filterCage === "UNASSIGNED" && gCage !== "") return false;
            if (state.filterCage !== "UNASSIGNED" && gCage !== state.filterCage) return false;
          }
          if (q) {
            const hay = `${g.name} ${g.cage} ${g.morph} ${g.het} ${g.notes}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        }).sort((a, b) => (a.dod ? 1 : 0) - (b.dod ? 1 : 0));
      }

      function renderCards() {
        syncMorphFilterOptions();
        syncCageFilterOptions();
        const container = document.getElementById("cardsContainer");
        const list = getFilteredGliders();

        if (list.length === 0) {
          container.innerHTML = `
            <div class="empty-state" style="grid-column:1/-1;">
              <p style="font-size:1rem; font-weight:800; color:var(--text-main); margin-bottom:6px;">Belum ada data Sugar Glider yang sesuai</p>
              <p style="font-size:0.84rem; margin-bottom:14px;">Mulai dengan menambahkan data Sugar Glider pertama Anda ke dalam koloni.</p>
              <button type="button" class="btn btn-primary" data-action="quick-add-top">+ Tambah Glider Sekarang</button>
            </div>
          `;
          return;
        }

        const ripCount = list.filter(x => x.dod).length;
        container.innerHTML = list.map((g, idx) => {
          const sire = getGliderById(g.sireId);
          const dam = getGliderById(g.damId);
          const children = getChildren(g.id);
          const age = calculateDurationText(g.dob, g.dod);
          const gen = getGenerationLevel(g.id);
          const lastWeight = (g.weights && g.weights.length > 0)
            ? [...g.weights].sort((a, b) => (b.date || "").localeCompare(a.date || ""))[0]
            : null;

          const sexBadgeClass = g.sex === "Jantan" ? "badge-male" : (g.sex === "Betina" ? "badge-female" : "badge-unknown");
          const sexSymbol = g.sex === "Jantan" ? "♂ Jantan" : (g.sex === "Betina" ? "♀ Betina" : "? Belum Jelas");

          const avatarHTML = g.photoData
            ? `<img src="${escapeHTML(g.photoData)}" alt="${escapeHTML(g.name)}" class="glider-avatar">`
            : `<div class="glider-avatar-placeholder">${escapeHTML(g.name.slice(0, 2).toUpperCase())}</div>`;

          const childrenHTML = children.length > 0
            ? children.map(c => `<button type="button" class="rel-link" data-action="focus-global" data-id="${escapeHTML(c.id)}">${escapeHTML(c.name)}</button>`).join(", ")
            : "<span style='color:var(--text-muted)'>Belum ada</span>";

          const sireHTML = sire
            ? `<button type="button" class="rel-link" data-action="focus-global" data-id="${escapeHTML(sire.id)}">${escapeHTML(sire.name)}</button>`
            : "<span style='color:var(--text-muted)'>Luar / Tidak tercatat</span>";

          const damHTML = dam
            ? `<button type="button" class="rel-link" data-action="focus-global" data-id="${escapeHTML(dam.id)}">${escapeHTML(dam.name)}</button>`
            : "<span style='color:var(--text-muted)'>Luar / Tidak tercatat</span>";

          return `
            ${g.dod && idx > 0 && !list[idx - 1].dod ? `<div class="rip-divider">🕊️ Kenangan (${ripCount})</div>` : ""}
            <article class="glider-card${g.dod ? ' is-rip' : ''}${g.photoData ? ' has-cover' : ''} sex-${escapeHTML(g.sex)} ${g.dod ? "is-deceased" : ""}">
              ${g.photoData ? `<div class="card-cover"><img loading="lazy" src="${escapeHTML(g.photoData)}" alt="${escapeHTML(g.name)}"></div>` : ""}
              <div class="card-top">
                <div class="card-identity">
                  ${avatarHTML}
                  <div>
                    <div class="glider-name">
                      ${escapeHTML(g.name)}
                      <span class="badge ${sexBadgeClass}">${sexSymbol}</span>
                    </div>
                    <div style="font-size:0.72rem; color:var(--text-muted); margin-top:3px; display:flex; flex-wrap:wrap; gap:4px;">
                      <span>F${gen}</span>
                      ${g.cage ? `<span class="badge badge-cage">🏠 ${escapeHTML(g.cage)}</span>` : ""}
                      ${g.publicStatus === "available" ? `<span class="badge badge-public">🌐 Open Adopt</span>` : ""}
                    </div>
                  </div>
                </div>
                <span class="badge ${g.dod ? "badge-deceased" : "badge-alive"}">
                  ${g.dod ? "RIP" : "Hidup"}
                </span>
              </div>

              <div class="genetics-box">
                <div class="gen-row">
                  <span class="gen-label">Morph:</span>
                  <span class="gen-val">${escapeHTML(g.morph || "-")}</span>
                </div>
                <div class="gen-row">
                  <span class="gen-label">Het:</span>
                  <div class="gen-val">${formatHetPillsHTML(g.het)}</div>
                </div>
              </div>

              <div class="meta-list">
                <div class="meta-item">Kode: <strong>${escapeHTML(g.originId || legacyGliderCode(g))}</strong></div>
                ${g.dob ? `<div class="meta-item">Lahir (OOP): <strong>${formatDateID(g.dob)}</strong> ${age ? `(${age})` : ""}</div>` : ""}
                ${g.adoptionDate ? `<div class="meta-item">Tgl Adopsi: <strong>${formatDateID(g.adoptionDate)}</strong></div>` : ""}
                ${lastWeight ? `<div class="meta-item">Berat terakhir: <strong>${lastWeight.grams} gr</strong></div>` : ""}
                ${g.dod ? `<div class="meta-item">Mati / RIP: <strong>${formatDateID(g.dod)}</strong></div>` : ""}
                ${g.notes ? `<div class="meta-item">Catatan: ${escapeHTML(g.notes)}</div>` : ""}
              </div>

              ${(sire || dam || children.length) ? `<div class="rel-box">
                ${sire ? `<div><strong>Bapak:</strong> ${sireHTML}</div>` : ""}
                ${dam ? `<div><strong>Ibu:</strong> ${damHTML}</div>` : ""}
                ${children.length ? `<div><strong>Anak (${children.length}):</strong> ${childrenHTML}</div>` : ""}
              </div>` : ""}

              <div class="card-actions">
                <button type="button" class="btn btn-primary btn-sm ca-cert" data-action="open-certificate" data-id="${escapeHTML(g.id)}">📜 Cetak Sertifikat</button>
                <button type="button" class="btn btn-secondary btn-sm ca-edit" data-action="edit" data-id="${escapeHTML(g.id)}">✏️ Edit</button>
                <div class="card-more">
                  <button type="button" class="btn btn-secondary btn-sm card-more-btn" aria-label="Aksi lainnya" aria-haspopup="true">⋯</button>
                  <div class="card-menu" role="menu">
                    <button type="button" class="btn btn-secondary btn-sm" data-action="open-transfer" data-id="${escapeHTML(g.id)}">🤝 Transfer ke Adopter</button>
                    <button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${escapeHTML(g.id)}">🗑️ Hapus</button>
                  </div>
                </div>
                <button type="button" class="btn btn-secondary btn-sm ca-half" data-action="focus-global" data-id="${escapeHTML(g.id)}">🧬 Cek Jodoh</button>
                <button type="button" class="btn btn-success-soft btn-sm ca-half" data-action="open-health" data-id="${escapeHTML(g.id)}">⚖️ Berat &amp; Vet</button>
              </div>
            </article>
          `;
        }).join("");
      }

      // =========================================================================
      // RENDER KANDANG & BREEDING LOG
      // =========================================================================
      function renderOpsTab() {
        const cagesContainer = document.getElementById("cagesContainer");
        const breedingContainer = document.getElementById("breedingLogsContainer");

        const cages = analyzeCages();
        if (cages.length === 0) {
          cagesContainer.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">Belum ada glider aktif.</div>`;
        } else {
          cagesContainer.innerHTML = cages.map(c => {
            const hasWarn = c.warnings.length > 0;
            return `
              <div class="cage-box ${hasWarn ? "has-warning" : ""}">
                <div class="cage-header">
                  <span class="cage-title">🏠 ${escapeHTML(c.cageName)}</span>
                  <span class="badge ${hasWarn ? "badge-cage-danger" : "badge-alive"}">${c.members.length} ekor</span>
                </div>
                ${hasWarn ? c.warnings.map(w => `<div class="inbreeding-alert" style="margin:0; font-size:0.74rem;">⚠️ ${escapeHTML(w)}</div>`).join("") : ""}
                <div class="cage-members">
                  ${c.members.map(m => {
                    const ageTxt = calculateDurationText(m.dob || m.adoptionDate, m.dod);
                    return `
                      <div class="cage-member-row">
                        <div>
                          <strong>${m.sex === "Jantan" ? "♂" : (m.sex === "Betina" ? "♀" : "?")} ${escapeHTML(m.name)}</strong>
                          <span style="color:var(--text-muted); font-size:0.73rem;"> (${escapeHTML(m.morph)}${ageTxt ? `, ${ageTxt}` : ""})</span>
                        </div>
                        <button type="button" class="btn btn-secondary btn-xs" data-action="edit" data-id="${escapeHTML(m.id)}">Pindah</button>
                      </div>
                    `;
                  }).join("")}
                </div>
              </div>
            `;
          }).join("");
        }

        if (state.breedingLogs.length === 0) {
          breedingContainer.innerHTML = `
            <div class="empty-state" style="grid-column:1/-1;">
              <p style="font-weight:700; margin-bottom:4px;">Belum ada catatan siklus kawin / In Pouch (IP).</p>
              <p style="font-size:0.81rem;">Klik <strong>+ Catat Kawin / IP Baru</strong>, nanti tanggal perkiraan OOP dan jadwal sapih joey dihitung sendiri.</p>
            </div>
          `;
        } else {
          const sortedLogs = [...state.breedingLogs].sort((a, b) => (b.eventDate || "").localeCompare(a.eventDate || ""));
          breedingContainer.innerHTML = sortedLogs.map(log => {
            const sire = getGliderById(log.sireId);
            const dam = getGliderById(log.damId);
            const isDone = log.status === "completed";

            const estIpDate = log.eventType === "ip" ? log.eventDate : addDaysToDateStr(log.eventDate, 16);
            const estOopDate = log.eventType === "ip" ? addDaysToDateStr(log.eventDate, 65) : addDaysToDateStr(log.eventDate, 81);
            const estWeanDate = addDaysToDateStr(estOopDate, 56);
            const daysToOop = getDaysDiffFromToday(estOopDate);

            let statusTag = `<span class="badge badge-alive">Aktif Memantau</span>`;
            if (isDone) {
              statusTag = `<span class="badge badge-deceased">Selesai / Sudah OOP</span>`;
            } else if (daysToOop !== null) {
              statusTag = daysToOop <= 0
                ? `<span class="badge badge-breed-today">Cek Kantong (OOP!)</span>`
                : `<span class="badge badge-breed-soon">OOP ±${daysToOop} hari lagi</span>`;
            }

            return `
              <div class="breeding-card ${isDone ? "completed" : ""}">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                  <strong>♂ ${escapeHTML(sire ? sire.name : "?")} × ♀ ${escapeHTML(dam ? dam.name : "?")}</strong>
                  ${statusTag}
                </div>
                <div style="font-size:0.74rem; color:var(--text-muted);">
                  Patokan: <strong>${log.eventType === "ip" ? "Terlihat IP" : "Terlihat Kawin"}</strong> pada ${formatDateID(log.eventDate)}
                </div>
                <div class="timeline-steps">
                  <div class="t-step">
                    <div class="t-step-label">Masuk Kantong</div>
                    <div class="t-step-date">${formatDateID(estIpDate)}</div>
                  </div>
                  <div class="t-step" style="border-color:#5eead4; background:#f0fdfa;">
                    <div class="t-step-label">Estimasi OOP</div>
                    <div class="t-step-date" style="color:#0f766e;">${formatDateID(estOopDate)}</div>
                  </div>
                  <div class="t-step">
                    <div class="t-step-label">Siap Sapih (8 Mgg)</div>
                    <div class="t-step-date">${formatDateID(estWeanDate)}</div>
                  </div>
                </div>
                ${log.notes ? `<div style="font-size:0.75rem; color:var(--text-main);">Catatan: ${escapeHTML(log.notes)}</div>` : ""}
                <div style="display:flex; gap:6px; margin-top:4px;">
                  ${!isDone ? `<button type="button" class="btn btn-success-soft btn-xs" data-action="complete-breeding" data-id="${escapeHTML(log.id)}">✓ Tandai Sudah OOP</button>` : ""}
                  <button type="button" class="btn btn-danger btn-xs" data-action="delete-breeding" data-id="${escapeHTML(log.id)}">Hapus</button>
                </div>
              </div>
            `;
          }).join("");
        }
      }

      // =========================================================================
      // HEALTH & WEIGHT MODAL HANDLERS
      // =========================================================================
      function openHealthModal(gliderId) {
        const g = getGliderById(gliderId);
        if (!g) return;
        document.getElementById("healthGliderId").value = g.id;
        document.getElementById("healthModalTitle").textContent = `⚖️ Log Berat Badan & Medis: ${g.name}`;

        const todayStr = new Date().toISOString().slice(0, 10);
        document.getElementById("wDate").value = todayStr;
        document.getElementById("wGrams").value = "";
        document.getElementById("wNote").value = "";
        document.getElementById("mDate").value = todayStr;
        document.getElementById("mTitle").value = "";
        document.getElementById("mDetail").value = "";

        renderHealthModalContent(g);
        document.getElementById("healthModal").classList.add("open");
      }

      function renderHealthModalContent(g) {
        const chartBox = document.getElementById("weightChartContainer");
        const wList = document.getElementById("weightHistoryList");
        const mList = document.getElementById("medicalHistoryList");

        const weightsAsc = [...(g.weights || [])].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
        const weightsDesc = [...weightsAsc].reverse();

        if (weightsAsc.length < 2) {
          chartBox.innerHTML = `<div style="font-size:0.79rem; color:var(--text-muted); text-align:center;">Catat minimal 2 data timbangan untuk melihat grafik kurva pertumbuhan berat badan.</div>`;
        } else {
          const minW = Math.min(...weightsAsc.map(x => Number(x.grams)));
          const maxW = Math.max(...weightsAsc.map(x => Number(x.grams)));
          const span = Math.max(10, maxW - minW);
          const svgW = 540;
          const svgH = 110;
          const pad = 18;

          const pts = weightsAsc.map((item, idx) => {
            const x = pad + (idx / (weightsAsc.length - 1)) * (svgW - pad * 2);
            const y = svgH - pad - ((Number(item.grams) - minW) / span) * (svgH - pad * 2);
            return { x: Math.round(x), y: Math.round(y), grams: item.grams, date: formatDateID(item.date) };
          });

          const poly = pts.map(p => `${p.x},${p.y}`).join(" ");
          chartBox.innerHTML = `
            <div style="font-size:0.77rem; font-weight:700; margin-bottom:4px; color:var(--primary);">📈 Kurva Pertumbuhan Berat Badan (${minW} gr – ${maxW} gr)</div>
            <svg viewBox="0 0 ${svgW} ${svgH}" style="width:100%; height:110px; display:block;">
              <polyline fill="none" stroke="#2563eb" stroke-width="2.5" points="${poly}" />
              ${pts.map(p => `
                <circle cx="${p.x}" cy="${p.y}" r="4" fill="#0284c7" />
                <text x="${p.x}" y="${p.y - 7}" font-size="9" font-weight="bold" text-anchor="middle" fill="#0f172a">${p.grams}g</text>
              `).join("")}
            </svg>
          `;
        }

        if (weightsDesc.length === 0) {
          wList.innerHTML = `<div style="padding:12px; font-size:0.77rem; color:var(--text-muted);">Belum ada riwayat timbangan.</div>`;
        } else {
          wList.innerHTML = weightsDesc.map((w, idx) => `
            <div class="log-list-item">
              <div>
                <strong>${w.grams} gram</strong> • <span style="color:var(--text-muted);">${formatDateID(w.date)}</span>
                ${w.note ? `<div style="font-size:0.73rem; color:var(--text-muted);">${escapeHTML(w.note)}</div>` : ""}
              </div>
              <button type="button" class="btn btn-danger btn-xs" data-del-weight="${idx}">&times;</button>
            </div>
          `).join("");
        }

        const medDesc = [...(g.medicalLogs || [])].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
        if (medDesc.length === 0) {
          mList.innerHTML = `<div style="padding:12px; font-size:0.77rem; color:var(--text-muted);">Belum ada catatan medis / vet.</div>`;
        } else {
          mList.innerHTML = medDesc.map((m, idx) => `
            <div class="log-list-item">
              <div>
                <strong>${escapeHTML(m.title)}</strong> • <span style="color:var(--text-muted);">${formatDateID(m.date)}</span>
                ${m.detail ? `<div style="font-size:0.73rem; color:var(--text-muted);">${escapeHTML(m.detail)}</div>` : ""}
              </div>
              <button type="button" class="btn btn-danger btn-xs" data-del-med="${idx}">&times;</button>
            </div>
          `).join("");
        }
      }

      // =========================================================================
      // CERTIFICATE PEDIGREE MODAL
      // =========================================================================
      function openCertificateModal(gliderId) {
        const g = getGliderById(gliderId);
        if (!g) return;

        const sire = getGliderById(g.sireId);
        const dam = getGliderById(g.damId);
        const patGrandsire = sire ? getGliderById(sire.sireId) : null;
        const patGranddam = sire ? getGliderById(sire.damId) : null;
        const matGrandsire = dam ? getGliderById(dam.sireId) : null;
        const matGranddam = dam ? getGliderById(dam.damId) : null;

        const certCode = g.originId || legacyGliderCode(g);
        const todayIssued = formatDateID(new Date().toISOString().slice(0, 10));

        const formatAncLine = (obj) => obj
          ? `<strong>${escapeHTML(obj.name)}</strong><br><span style="color:#475569;">${escapeHTML(obj.morph)} ${obj.het && obj.het !== "-" ? `(${escapeHTML(obj.het)})` : ""}</span>`
          : `<span style="color:#94a3b8;">Luar / Tidak Tercatat</span>`;

        const photoEl = g.photoData
          ? `<img src="${escapeHTML(g.photoData)}" alt="${escapeHTML(g.name)}" class="cert-photo">`
          : `<div class="cert-photo">SG</div>`;

        document.getElementById("certificateRenderArea").innerHTML = `
          <div class="cert-paper">
            <div class="cert-header">
              ${state.profile.logo ? `<img class="cert-logo" src="${escapeHTML(state.profile.logo)}" alt="">` : ""}<div class="cert-kennel">${escapeHTML(state.profile.kennelName || "Tama Exotics")} • ${escapeHTML(state.profile.city || "Indonesia")}</div>
              <div class="cert-title">Official Sugar Glider Pedigree Certificate</div>
              <div class="cert-sub">No. Registrasi Silsilah: <strong>${certCode}</strong> • Diterbitkan: ${todayIssued}</div>
            </div>

            <div class="cert-subject-grid">
              ${photoEl}
              <div style="display:flex; flex-direction:column; gap:4px; font-size:0.84rem;">
                <div style="font-size:1.18rem; font-weight:800; color:#0f172a;">${escapeHTML(g.name)} (${g.sex === "Jantan" ? "♂ Jantan" : (g.sex === "Betina" ? "♀ Betina" : "?")})</div>
                <div><strong>Morph Visual:</strong> ${escapeHTML(g.morph)}</div>
                <div><strong>Gen Bawaan (Het):</strong> ${escapeHTML(g.het || "Non-Het")}</div>
                <div><strong>Tanggal Lahir (OOP):</strong> ${formatDateID(g.dob)} • <strong>Generasi:</strong> F${getGenerationLevel(g.id)}</div>
                ${g.notes ? `<div><strong>Catatan Breeder:</strong> ${escapeHTML(g.notes)}</div>` : ""}
              </div>
            </div>

            <div style="font-size:0.78rem; font-weight:800; text-transform:uppercase; color:#b45309; margin-bottom:8px;">Garis Keturunan 3 Generasi (Lineage)</div>
            <div class="cert-tree-grid">
              <div class="cert-ancestor-box" style="border-left:3px solid #0284c7;">
                <div class="cert-ancestor-role">Bapak (Sire ♂)</div>
                ${formatAncLine(sire)}
              </div>
              <div class="cert-ancestor-box" style="border-left:3px solid #db2777;">
                <div class="cert-ancestor-role">Ibu (Dam ♀)</div>
                ${formatAncLine(dam)}
              </div>
              <div class="cert-ancestor-box">
                <div class="cert-ancestor-role">Kakek Jalur Bapak (Paternal Grandsire)</div>
                ${formatAncLine(patGrandsire)}
              </div>
              <div class="cert-ancestor-box">
                <div class="cert-ancestor-role">Kakek Jalur Ibu (Maternal Grandsire)</div>
                ${formatAncLine(matGrandsire)}
              </div>
              <div class="cert-ancestor-box">
                <div class="cert-ancestor-role">Nenek Jalur Bapak (Paternal Granddam)</div>
                ${formatAncLine(patGranddam)}
              </div>
              <div class="cert-ancestor-box">
                <div class="cert-ancestor-role">Nenek Jalur Ibu (Maternal Granddam)</div>
                ${formatAncLine(matGranddam)}
              </div>
            </div>

            <div class="cert-footer">
              <div>
                Dibuat lewat <strong>GliderTree</strong>.<br>
                Data silsilah dicatat berdasarkan catatan breeding resmi breeder.
              </div>
              <div style="text-align:right;">
                <strong>${escapeHTML(state.profile.kennelName || "Tama Exotics")}</strong><br>
                ${state.profile.whatsapp ? `WA: +${escapeHTML(state.profile.whatsapp)}` : "Breeder Terverifikasi"}
              </div>
            </div>
          </div>
        `;

        document.getElementById("certificateModal").classList.add("open");
        document.getElementById("certificateRenderArea").insertAdjacentHTML("beforeend",
          '<div class="support-line no-print-cert">Terbantu? <button type="button" data-support>💚 Dukung GliderTree</button></div>');
        publishCertificate(g);
      }

      // =========================================================================
      // RENDER KATALOG PUBLIK
      // =========================================================================
      function renderPublicCatalog() {
        const grid = document.getElementById("publicCatalogGrid");
        if (!grid) return;

        const combinedMap = new Map();
        state.publicCatalog.forEach(row => {
          const gd = row.glider_data || {};
          combinedMap.set(`${row.owner_id}_${row.glider_id}`, {
            key: `${row.owner_id}_${row.glider_id}`,
            kennelName: row.kennel_name,
            city: row.city,
            whatsapp: row.whatsapp,
            ...gd
          });
        });

        if (currentUser) {
          ownGliders()
            .filter(g => !g.dod && (g.publicStatus === "available" || g.publicStatus === "booked"))
            .forEach(g => {
              const sire = getGliderById(g.sireId);
              const dam = getGliderById(g.damId);
              combinedMap.set(`${currentUser.id}_${g.id}`, {
            key: `${currentUser.id}_${g.id}`,
                kennelName: state.profile.kennelName,
                kennelLogo: state.profile.logo || "",
                city: state.profile.city,
                whatsapp: state.profile.whatsapp,
                id: g.id,
                name: g.name,
                sex: g.sex,
                morph: g.morph,
                het: g.het,
                dob: g.dob,
                publicStatus: g.publicStatus,
                adoptFee: g.adoptFee,
                photoData: g.photoData,
                notes: g.notes,
                sireInfo: sire ? `${sire.name} (${sire.morph})` : "Luar / Tidak tercatat",
                damInfo: dam ? `${dam.name} (${dam.morph})` : "Luar / Tidak tercatat"
              });
            });
        }

        const allItems = Array.from(combinedMap.values());
        syncCatalogFilters(allItems);
        const items = filterCatalogItems(allItems);
        const cnt = document.getElementById("catCount");
        if (cnt) cnt.textContent = allItems.length ? `${items.length} dari ${allItems.length} joey` : "";
        if (allItems.length > 0 && items.length === 0) {
          grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;"><p style="font-weight:700;">Tidak ada joey yang cocok dengan filter.</p><p style="font-size:0.82rem;">Coba ubah kata kunci, morph, atau kelamin.</p></div>';
          return;
        }
        if (items.length === 0) {
          grid.innerHTML = `
            <div class="empty-state" style="grid-column:1/-1;">
              <p style="font-weight:700; margin-bottom:6px;">Belum ada joey yang dibuka di Katalog Publik.</p>
              <p style="font-size:0.82rem;">Untuk menampilkan joey ke katalog ini, klik <strong>Edit</strong> pada salah satu glider lalu ubah <em>Status Katalog Publik</em> menjadi <strong>Available for Adopt</strong>.</p>
            </div>
          `;
          return;
        }

        grid.innerHTML = items.map(item => {
          const age = calculateDurationText(item.dob, "");
          const isBooked = item.publicStatus === "booked";
          const cleanWa = String(item.whatsapp || "").replace(/[^0-9]/g, "");
          const waMsg = encodeURIComponent(`Halo ${item.kennelName || "Breeder"}, saya melihat joey ${item.name} (${item.morph}, ${item.sex}) di katalog GliderTree. Apakah masih tersedia?`);
          const waLink = cleanWa ? `https://wa.me/${cleanWa}?text=${waMsg}` : "";

          return `
            <article class="catalog-card" id="joey-${escapeHTML(item.key)}">
              <div class="catalog-photo-box">
                ${item.photoData
                  ? `<img loading="lazy" src="${escapeHTML(item.photoData)}" alt="${escapeHTML(item.name)}">`
                  : `<span style="font-size:1.45rem; font-weight:800; color:#64748b;">🐾 ${escapeHTML(item.name)}</span>`
                }
                <span class="catalog-status-ribbon" style="${isBooked ? "background:#d97706;" : ""}">
                  ${isBooked ? "BOOKED" : "AVAILABLE FOR ADOPT"}
                </span>
              </div>
              <div class="catalog-body">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                  <strong style="font-size:1.03rem;">${escapeHTML(item.name)}</strong>
                  <span class="badge ${item.sex === "Jantan" ? "badge-male" : "badge-female"}">${escapeHTML(item.sex)}</span>
                </div>
                <div style="font-size:0.82rem; font-weight:700; color:var(--primary);">
                  ${escapeHTML(item.morph)} <span style="font-weight:500; color:var(--text-muted);">(Het: ${escapeHTML(item.het || "-")})</span>
                </div>
                <div style="font-size:0.77rem; color:var(--text-muted);">
                  OOP: <strong>${formatDateID(item.dob)}</strong> ${age ? `(${age})` : ""}<br>
                  Induk: ♂ ${escapeHTML(item.sireInfo || "-")} × ♀ ${escapeHTML(item.damInfo || "-")}<br>
                  ${item.kennelLogo ? `<img class="kennel-avatar" src="${escapeHTML(item.kennelLogo)}" alt="">` : ""}Breeder: <strong>${escapeHTML(item.kennelName || "Breeder")}</strong> ${item.city ? `(${escapeHTML(item.city)})` : ""}
                </div>
                ${item.adoptFee ? `<div style="background:#fef3c7; color:#92400e; padding:5px 8px; border-radius:6px; font-size:0.76rem; font-weight:700;">${escapeHTML(item.adoptFee)}</div>` : ""}
                <div style="margin-top:auto; padding-top:6px;">
                  ${waLink
                    ? `<a href="${waLink}" target="_blank" rel="noopener noreferrer" class="btn btn-success-soft btn-sm" style="width:100%;">💬 Hubungi Breeder via WhatsApp</a>`
                    : `<span style="font-size:0.74rem; color:var(--text-muted);">Kontak WhatsApp belum dicantumkan breeder</span>`
                  }
                  <button type="button" class="btn btn-secondary btn-sm catalog-share" style="width:100%; margin-top:6px;" data-key="${escapeHTML(item.key)}" data-name="${escapeHTML(item.name)}" data-morph="${escapeHTML(item.morph)}" data-kennel="${escapeHTML(item.kennelName || "Breeder")}">🔗 Bagikan Joey</button>
                  <button type="button" class="btn btn-ghost btn-sm catalog-kennel" style="width:100%; margin-top:4px;" data-kennel="${escapeHTML(item.kennelName || "")}">🏠 Joey lain dari ${escapeHTML(item.kennelName || "breeder ini")}</button>
                </div>
              </div>
            </article>
          `;
        }).join("");
      }

      // =========================================================================
      // GLOBAL PEDIGREE CHART RENDERING
      // =========================================================================
      function renderGlobalPedigree() {
        const select = document.getElementById("plannerSelect");
        const lanesContainer = document.getElementById("globalLanesContainer");
        const advisorBox = document.getElementById("breedingAdvisor");

        const visibleGliders = state.hideRipGlobal
          ? state.gliders.filter(g => !g.dod)
          : state.gliders.slice();

        select.innerHTML = `<option value="">-- Klik kotak di peta atau pilih glider --</option>` +
          state.gliders.map(g => {
            const ageTxt = calculateDurationText(g.dob || g.adoptionDate, g.dod);
            return `
              <option value="${escapeHTML(g.id)}" ${g.id === state.selectedGlobalId ? "selected" : ""}>
                ${g.sex === "Jantan" ? "♂" : (g.sex === "Betina" ? "♀" : "?")} ${escapeHTML(g.name)} (${escapeHTML(g.morph)}${ageTxt ? `, ${ageTxt}` : ""})${g.dod ? " [RIP]" : ""}
              </option>
            `;
          }).join("");

        if (visibleGliders.length === 0) {
          lanesContainer.innerHTML = `<div class="empty-state">Tidak ada data sugar glider untuk ditampilkan di peta silsilah.</div>`;
          document.getElementById("globalSvgLayer").innerHTML = "";
          advisorBox.innerHTML = "";
          return;
        }

        const selected = getGliderById(state.selectedGlobalId);
        const ancestorsMap = selected ? getAncestorsMap(selected.id) : new Map();
        const descendantsSet = selected ? getDescendantsSet(selected.id) : new Set();

        const genMap = {};
        visibleGliders.forEach(g => {
          const lvl = getGenerationLevel(g.id);
          if (!genMap[lvl]) genMap[lvl] = [];
          genMap[lvl].push(g);
        });

        const levels = Object.keys(genMap).map(Number).sort((a, b) => a - b);
        const parentSlotOrder = new Map();
        let slotCounter = 0;

        lanesContainer.innerHTML = levels.map(lvl => {
          const members = genMap[lvl];

          members.sort((a, b) => {
            const keyA = `${a.sireId || ""}_${a.damId || ""}`;
            const keyB = `${b.sireId || ""}_${b.damId || ""}`;
            const orderA = parentSlotOrder.has(keyA)
              ? parentSlotOrder.get(keyA)
              : Math.min(
                  parentSlotOrder.has(a.sireId) ? parentSlotOrder.get(a.sireId) : 9999,
                  parentSlotOrder.has(a.damId) ? parentSlotOrder.get(a.damId) : 9999
                );
            const orderB = parentSlotOrder.has(keyB)
              ? parentSlotOrder.get(keyB)
              : Math.min(
                  parentSlotOrder.has(b.sireId) ? parentSlotOrder.get(b.sireId) : 9999,
                  parentSlotOrder.has(b.damId) ? parentSlotOrder.get(b.damId) : 9999
                );
            if (orderA !== orderB) return orderA - orderB;
            return (a.dob || "").localeCompare(b.dob || "");
          });

          const used = new Set();
          const blocks = [];

          members.forEach(m => {
            if (used.has(m.id)) return;
            const kids = getChildren(m.id);
            let partner = null;
            for (let i = 0; i < kids.length; i++) {
              const k = kids[i];
              const otherId = k.sireId === m.id ? k.damId : k.sireId;
              if (otherId && !used.has(otherId)) {
                const candidate = members.find(x => x.id === otherId);
                if (candidate) {
                  partner = candidate;
                  break;
                }
              }
            }

            if (partner) {
              used.add(m.id);
              used.add(partner.id);
              const sire = m.sex === "Jantan" ? m : partner;
              const dam = m.sex === "Jantan" ? partner : m;
              const currentSlot = slotCounter++;
              parentSlotOrder.set(sire.id, currentSlot);
              parentSlotOrder.set(dam.id, currentSlot);
              parentSlotOrder.set(`${sire.id}_${dam.id}`, currentSlot);
              parentSlotOrder.set(`${dam.id}_${sire.id}`, currentSlot);
              blocks.push({ type: "pair", items: [sire, dam] });
            }
          });

          const remaining = members.filter(m => !used.has(m.id));
          const sibGroups = new Map();
          remaining.forEach(m => {
            if (m.sireId || m.damId) {
              const pKey = `${m.sireId || "none"}__${m.damId || "none"}`;
              if (!sibGroups.has(pKey)) sibGroups.set(pKey, []);
              sibGroups.get(pKey).push(m);
            } else {
              const currentSlot = slotCounter++;
              parentSlotOrder.set(m.id, currentSlot);
              blocks.push({ type: "single", items: [m] });
            }
          });

          sibGroups.forEach((sibs) => {
            const currentSlot = slotCounter++;
            sibs.forEach(s => parentSlotOrder.set(s.id, currentSlot));
            if (sibs.length > 1) {
              const sireObj = getGliderById(sibs[0].sireId);
              const damObj = getGliderById(sibs[0].damId);
              const label = (sireObj || damObj)
                ? `Anakan ${sireObj ? sireObj.name : "?"} × ${damObj ? damObj.name : "?"}`
                : "Saudara Sekandung";
              blocks.push({ type: "siblings", label, items: sibs });
            } else {
              blocks.push({ type: "single", items: sibs });
            }
          });

          const buildNodeHTML = (g) => {
            const sexCls = g.sex === "Jantan" ? "male" : (g.sex === "Betina" ? "female" : "");
            const sym = g.sex === "Jantan" ? "♂" : (g.sex === "Betina" ? "♀" : "?");
            const ageShort = calculateDurationText(g.dob || g.adoptionDate, g.dod);
            let stateCls = "";
            const tags = [];

            if (g.dod) {
              stateCls += " is-rip";
              tags.push(`<span class="g-node-tag tag-rip">RIP</span>`);
            }

            if (g.transferredTo) {
              stateCls += " is-adopted";
              tags.push(`<span class="g-node-tag" style="background:#e5e7eb;color:#374151;">Sudah Diadopsi</span>`);
            }

            if (selected) {
              if (g.id === selected.id) {
                stateCls += " is-selected";
                tags.push(`<span class="g-node-tag" style="background:#dbeafe;color:#1e40af;">Dipilih</span>`);
              } else if (ancestorsMap.has(g.id)) {
                stateCls += " is-ancestor";
                tags.push(`<span class="g-node-tag tag-rel">Leluhur (F-${ancestorsMap.get(g.id)})</span>`);
              } else if (descendantsSet.has(g.id)) {
                stateCls += " is-descendant";
                tags.push(`<span class="g-node-tag tag-rel">Keturunan</span>`);
              } else if (!g.dod && !selected.dod && selected.sex !== "Belum Diketahui" && g.sex !== "Belum Diketahui" && g.sex !== selected.sex) {
                const kin = evaluateKinship(selected.id, g.id);
                if (kin.related) {
                  stateCls += " mate-warn";
                  tags.push(`<span class="g-node-tag tag-warn">Sedarah</span>`);
                } else {
                  const ageEval = evaluateAgeCompatibility(selected, g);
                  if (ageEval.status === "gap" || ageEval.status === "immature") {
                    stateCls += " mate-age-gap";
                    tags.push(`<span class="g-node-tag tag-safe">Outcross</span>`);
                    tags.push(`<span class="g-node-tag tag-age-gap">${ageEval.status === "immature" ? "Belum Matang" : `Selisih ${ageEval.diffMonths} Bln`}</span>`);
                  } else {
                    stateCls += " mate-safe";
                    tags.push(`<span class="g-node-tag tag-safe">Cocok &amp; Sepadan</span>`);
                  }
                }
              } else {
                stateCls += " is-dimmed";
              }
            }

            return `
              <div class="g-node ${sexCls} ${stateCls}" data-node-id="${escapeHTML(g.id)}" data-action="toggle-global-node" data-id="${escapeHTML(g.id)}">
                <div>
                  <div class="g-node-top">
                    <div class="g-node-name" title="${escapeHTML(g.name)}">${sym} ${escapeHTML(g.name)}</div>
                    ${ageShort ? `<span class="g-node-age">${escapeHTML(ageShort)}</span>` : ""}
                  </div>
                  <div class="g-node-morph">${escapeHTML(g.morph)}</div>
                  <div class="g-node-het">Het: ${escapeHTML(g.het || "-")}</div>
                </div>
                ${tags.length > 0 ? `<div class="g-node-tags">${tags.join("")}</div>` : ""}
              </div>
            `;
          };

          const blocksHTML = blocks.map(b => {
            if (b.type === "pair") {
              const pairKey = `${b.items[0].id}__${b.items[1].id}`;
              return `
                <div class="pair-cluster" data-pair-key="${escapeHTML(pairKey)}">
                  ${buildNodeHTML(b.items[0])}
                  <div class="pair-heart" title="Pasangan Breeding">&hearts;</div>
                  ${buildNodeHTML(b.items[1])}
                </div>
              `;
            }
            if (b.type === "siblings") {
              return `
                <div class="sibling-cluster">
                  <span class="sibling-cluster-badge">${escapeHTML(b.label)}</span>
                  ${b.items.map(item => buildNodeHTML(item)).join("")}
                </div>
              `;
            }
            return buildNodeHTML(b.items[0]);
          }).join("");

          const laneTitle = lvl === 0
            ? `Generasi F0 — Indukan Awal / Beli Luar (${members.length} ekor)`
            : `Generasi F${lvl} — Turunan ke-${lvl} (${members.length} ekor)`;

          return `
            <div class="gen-lane">
              <div class="gen-lane-header">${laneTitle}</div>
              <div class="gen-lane-nodes">${blocksHTML}</div>
            </div>
          `;
        }).join("");

        renderBreedingAdvisor(selected);
        requestAnimationFrame(drawGlobalConnectors);
      }

      function drawGlobalConnectors() {
        if (window.__gtZoomSuspend) window.__gtZoomSuspend();
        const board = document.getElementById("globalBoard");
        const svg = document.getElementById("globalSvgLayer");
        if (!board || !svg) return;

        const width = board.scrollWidth;
        const height = board.scrollHeight;
        svg.setAttribute("width", width);
        svg.setAttribute("height", height);
        svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

        const boardRect = board.getBoundingClientRect();
        const nodePos = {};

        board.querySelectorAll("[data-node-id]").forEach(el => {
          const id = el.dataset.nodeId;
          const r = el.getBoundingClientRect();
          nodePos[id] = {
            cx: (r.left - boardRect.left) + r.width / 2,
            top: r.top - boardRect.top,
            bottom: r.bottom - boardRect.top
          };
        });

        const pairPos = {};
        board.querySelectorAll("[data-pair-key]").forEach(el => {
          const key = el.dataset.pairKey;
          const r = el.getBoundingClientRect();
          pairPos[key] = {
            cx: (r.left - boardRect.left) + r.width / 2,
            bottom: r.bottom - boardRect.top
          };
        });

        const familyGroups = new Map();

        state.gliders.forEach(child => {
          const cPos = nodePos[child.id];
          if (!cPos) return;

          const hasSire = child.sireId && nodePos[child.sireId];
          const hasDam = child.damId && nodePos[child.damId];
          if (!hasSire && !hasDam) return;

          const pKey1 = `${child.sireId}__${child.damId}`;
          const pKey2 = `${child.damId}__${child.sireId}`;
          const groupKey = pairPos[pKey1] ? pKey1 : (pairPos[pKey2] ? pKey2 : `${child.sireId || "none"}__${child.damId || "none"}`);

          if (!familyGroups.has(groupKey)) {
            let startX, startY;
            if (pairPos[pKey1]) {
              startX = pairPos[pKey1].cx;
              startY = pairPos[pKey1].bottom;
            } else if (pairPos[pKey2]) {
              startX = pairPos[pKey2].cx;
              startY = pairPos[pKey2].bottom;
            } else if (hasSire && hasDam) {
              startX = (nodePos[child.sireId].cx + nodePos[child.damId].cx) / 2;
              startY = Math.max(nodePos[child.sireId].bottom, nodePos[child.damId].bottom);
            } else if (hasSire) {
              startX = nodePos[child.sireId].cx;
              startY = nodePos[child.sireId].bottom;
            } else {
              startX = nodePos[child.damId].cx;
              startY = nodePos[child.damId].bottom;
            }

            familyGroups.set(groupKey, {
              startX,
              startY,
              childrenPos: []
            });
          }

          familyGroups.get(groupKey).childrenPos.push(cPos);
        });

        let paths = "";
        const colors = ["#4A553A", "#8B5E34", "#2E6F73", "#A64B63", "#5F7148", "#B47B38"];
        let colorIdx = 0;

        familyGroups.forEach(fam => {
          const stroke = colors[colorIdx % colors.length];
          const laneOffset = (colorIdx % 4) * 5;
          colorIdx++;

          const { startX, startY, childrenPos } = fam;
          const minChildTop = Math.min(...childrenPos.map(c => c.top));
          const busY = startY + (minChildTop - startY) * 0.45 + laneOffset;

          paths += `<path d="M ${startX} ${startY} L ${startX} ${busY}" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" />`;
          paths += `<circle cx="${startX}" cy="${startY}" r="3.5" fill="${stroke}" />`;

          const allX = [startX, ...childrenPos.map(c => c.cx)];
          const minX = Math.min(...allX);
          const maxX = Math.max(...allX);
          if (maxX > minX) {
            paths += `<path d="M ${minX} ${busY} L ${maxX} ${busY}" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" />`;
          }

          childrenPos.forEach(cp => {
            paths += `<path d="M ${cp.cx} ${busY} L ${cp.cx} ${cp.top}" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" />`;
            paths += `<circle cx="${cp.cx}" cy="${cp.top}" r="3.5" fill="${stroke}" />`;
          });
        });

        svg.innerHTML = paths;
      }

      function renderBreedingAdvisor(selected) {
        const advisorBox = document.getElementById("breedingAdvisor");
        if (!selected) {
          advisorBox.innerHTML = `
            <div class="advisor-header">
              <h3>💡 Cara Menggunakan Peta Silsilah &amp; Cek Jodoh</h3>
            </div>
            <p style="font-size:0.83rem; color:var(--text-muted);">
              Klik salah satu kotak Sugar Glider di atas (atau pilih lewat dropdown) untuk langsung melihat kandidat pasangan yang aman dari <strong>inbreeding</strong>, kecocokan umur, serta <strong>simulasi persentase morph anaknya</strong>.
            </p>
          `;
          return;
        }

        if (selected.dod) {
          advisorBox.innerHTML = `
            <div class="advisor-header">
              <h3>Rekomendasi Pasangan untuk ${escapeHTML(selected.name)}</h3>
            </div>
            <p style="font-size:0.83rem; color:var(--text-muted);">Individu ini berstatus <strong>RIP</strong> sehingga tidak tersedia untuk breeding baru.</p>
          `;
          return;
        }

        if (isArsip(selected)) {
          advisorBox.innerHTML = `
            <div class="advisor-header">
              <h3>${escapeHTML(selected.name)}: ${selected.transferredTo ? "Sudah Diadopsi" : "Arsip Leluhur"}</h3>
            </div>
            <p style="font-size:0.83rem; color:var(--text-muted);">Hanya rekam silsilah, tidak tersedia untuk cek jodoh.</p>
          `;
          return;
        }

        if (selected.sex === "Belum Diketahui") {
          advisorBox.innerHTML = `
            <div class="advisor-header">
              <h3>Rekomendasi Pasangan untuk ${escapeHTML(selected.name)}</h3>
            </div>
            <p style="font-size:0.83rem; color:var(--text-muted);">Jenis kelamin belum diketahui. Edit data individu ini menjadi Jantan atau Betina untuk mengecek kecocokan pasangan.</p>
          `;
          return;
        }

        const targetSex = selected.sex === "Jantan" ? "Betina" : "Jantan";
        const candidates = ownGliders().filter(g => !g.dod && g.id !== selected.id && g.sex === targetSex);

        if (candidates.length === 0) {
          advisorBox.innerHTML = `
            <div class="advisor-header">
              <h3>Rekomendasi Pasangan untuk ${escapeHTML(selected.name)} (${selected.sex})</h3>
            </div>
            <p style="font-size:0.83rem; color:var(--text-muted);">Belum ada individu <strong>${targetSex}</strong> yang aktif di koloni.</p>
          `;
          return;
        }

        const evaluated = candidates.map(c => {
          const kin = evaluateKinship(selected.id, c.id);
          const ageEval = evaluateAgeCompatibility(selected, c);
          let rank = 0;
          if (kin.related) rank = 3;
          else if (ageEval.status === "gap" || ageEval.status === "immature") rank = 2;
          else if (ageEval.status === "unknown") rank = 1;
          else rank = 0;

          return { glider: c, kin, ageEval, rank };
        }).sort((a, b) => {
          if (a.rank !== b.rank) return a.rank - b.rank;
          const dA = a.ageEval.diffMonths !== null ? a.ageEval.diffMonths : 999;
          const dB = b.ageEval.diffMonths !== null ? b.ageEval.diffMonths : 999;
          return dA - dB;
        });

        const validSimMate = evaluated.find(e => e.glider.id === state.simulatedMateId);
        if (!validSimMate) {
          const bestMate = evaluated.find(e => !e.kin.related) || evaluated[0];
          state.simulatedMateId = bestMate ? bestMate.glider.id : "";
        }

        const selAgeText = calculateDurationText(selected.dob || selected.adoptionDate, selected.dod) || "Umur belum diisi";

        let simHTML = "";
        const activeMate = getGliderById(state.simulatedMateId);
        if (activeMate) {
          const sireObj = selected.sex === "Jantan" ? selected : activeMate;
          const damObj = selected.sex === "Betina" ? selected : activeMate;
          const simResult = simulateOffspringGenetics(sireObj, damObj);
          const outcomes = simResult.outcomes;
          const simKin = evaluateKinship(sireObj.id, damObj.id);
          const simAge = evaluateAgeCompatibility(sireObj, damObj);

          simHTML = `
            <div class="simulator-box">
              <div class="sim-header">
                <h4>🧬 Prediksi Morph &amp; Het Anakan</h4>
                <span style="font-size:0.74rem; color:#1e40af; font-weight:600;">Bisa multi-het, Leu/Plat, dan masked gen</span>
              </div>

              <div class="sim-pair-banner">
                <div class="sim-parent-box">
                  <span style="font-size:0.69rem; font-weight:700; color:var(--male); text-transform:uppercase;">Pejantan (Sire ♂)</span>
                  <span class="sim-parent-title">${escapeHTML(sireObj.name)}</span>
                  <span class="sim-parent-sub">${escapeHTML(sireObj.morph)} • Het: ${escapeHTML(sireObj.het || "-")}</span>
                </div>
                <div style="font-size:1.15rem; font-weight:800; color:#e11d48; text-align:center;">&times;</div>
                <div class="sim-parent-box">
                  <span style="font-size:0.69rem; font-weight:700; color:var(--female); text-transform:uppercase;">Betina (Dam ♀)</span>
                  <span class="sim-parent-title">${escapeHTML(damObj.name)}</span>
                  <span class="sim-parent-sub">${escapeHTML(damObj.morph)} • Het: ${escapeHTML(damObj.het || "-")}</span>
                </div>
              </div>

              ${simResult.usedPedigreeInference ? `<div class="sim-pedigree-note">✓ <strong>Het dihitung dari silsilah:</strong> peluang het diambil dari data leluhur di pohon silsilah.</div>` : ""}
              ${simKin.related ? `<div class="inbreeding-alert" style="margin-bottom:12px;">⚠️ Hati-hati, pasangan ini sedarah (${escapeHTML(simKin.label)}).</div>` : ""}
              ${(simAge.status === "gap" || simAge.status === "immature") ? `<div class="inbreeding-alert" style="margin-bottom:12px;">⏳ Catatan Umur: ${escapeHTML(simAge.note)}.</div>` : ""}

              <div class="sim-results-grid">
                ${outcomes.map(o => `
                  <div class="sim-outcome-card">
                    <div class="sim-pct-row">
                      <span class="sim-morph-title">${escapeHTML(o.morph)}</span>
                      <span class="sim-pct-badge">${o.pct}%</span>
                    </div>
                    <div class="sim-het-desc">Gen Bawaan: ${escapeHTML(o.het)}</div>
                    ${window.gtMorphPattern ? window.gtMorphPattern(o.morph) : ""}
                    ${o.note ? `<div class="sim-gen-note">${escapeHTML(o.note)}</div>` : ""}
                    <div class="sim-bar-bg">
                      <div class="sim-bar-fill" style="width:${Math.min(100, o.pct)}%;"></div>
                    </div>
                  </div>
                `).join("")}
              </div>
            </div>
          `;
        }

        advisorBox.innerHTML = `
          <div class="advisor-header">
            <div>
              <h3>Rekomendasi Pasangan (${targetSex}) untuk ${escapeHTML(selected.name)}</h3>
              <p style="font-size:0.77rem; color:var(--text-muted); margin-top:2px;">
                Morph: <strong>${escapeHTML(selected.morph)}</strong> • Het: <strong>${escapeHTML(selected.het || "-")}</strong> • Umur: <strong>${escapeHTML(selAgeText)}</strong>
              </p>
            </div>
          </div>

          <div class="advisor-grid">
            ${evaluated.map(item => {
              const isSelectedSim = item.glider.id === state.simulatedMateId;
              let cardCls = "safe";
              let badgeHTML = `<span class="badge badge-alive">Ideal &amp; Cocok</span>`;

              if (item.kin.related) {
                cardCls = "warn";
                badgeHTML = `<span class="badge" style="background:#fee2e2;color:#991b1b;">Hindari (Sedarah)</span>`;
              } else if (item.ageEval.status === "immature") {
                cardCls = "age-gap";
                badgeHTML = `<span class="badge badge-age-warn">Tunggu Dewasa</span>`;
              } else if (item.ageEval.status === "gap") {
                cardCls = "age-gap";
                badgeHTML = `<span class="badge badge-age-warn">Umur Terpaut Jauh</span>`;
              } else if (item.ageEval.status === "unknown") {
                cardCls = "safe";
                badgeHTML = `<span class="badge badge-alive">Outcross (Cek Umur)</span>`;
              }

              return `
                <div class="mate-card ${cardCls}" style="${isSelectedSim ? "box-shadow: 0 0 0 2px #2563eb;" : ""}">
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                    <strong>${item.glider.sex === "Jantan" ? "♂" : "♀"} ${escapeHTML(item.glider.name)}</strong>
                    ${badgeHTML}
                  </div>
                  <div style="color:var(--primary); font-weight:700; font-size:0.79rem;">
                    ${escapeHTML(item.glider.morph)} <span style="font-weight:500; color:var(--text-muted);">(Het: ${escapeHTML(item.glider.het || "-")})</span>
                  </div>
                  <div class="mate-meta-row">
                    <span>Umur: <strong>${escapeHTML(item.ageEval.ageBText)}</strong></span>
                    <span>${item.ageEval.diffMonths !== null ? `Selisih: <strong>${item.ageEval.diffMonths} bln</strong>` : "Selisih: -"}</span>
                  </div>
                  <div style="font-size:0.75rem; color:var(--text-main);">
                    • Darah: <strong>${escapeHTML(item.kin.label)}</strong><br>
                    • Umur: ${escapeHTML(item.ageEval.note)}
                  </div>
                  <div style="margin-top:4px;">
                    <button type="button" class="btn ${isSelectedSim ? "btn-primary" : "btn-success-soft"} btn-sm" style="width:100%;" data-action="simulate-mate" data-id="${escapeHTML(item.glider.id)}">
                      ${isSelectedSim ? "✓ Sedang Disimulasikan" : "🧬 Simulasikan Hasil Anak"}
                    </button>
                  </div>
                </div>
              `;
            }).join("")}
          </div>

          ${simHTML}
        `;
      }

      // =========================================================================
      // SANDBOX FREE BREEDING CALCULATOR RENDERING & HANDLERS
      // =========================================================================
      function renderSandboxHetTags(side) {
        const list = side === "A" ? state.sandbox.hetsA : state.sandbox.hetsB;
        const container = document.getElementById(side === "A" ? "sbHetTagsA" : "sbHetTagsB");
        if (!container) return;

        if (list.length === 0) {
          container.innerHTML = `<span class="het-empty-hint">Non-Het (Belum ada gen het dipilih)</span>`;
          return;
        }
        container.innerHTML = list.map((item, idx) => `
          <span class="het-tag">
            ${escapeHTML(item)}
            <button type="button" class="het-tag-remove" data-sb-remove-het="${side}:${idx}" title="Hapus Het">&times;</button>
          </span>
        `).join("");
      }

      function syncSandboxControlsFromState() {
        const sb = state.sandbox;

        const mSelA = document.getElementById("sbMorphA");
        const mCusA = document.getElementById("sbMorphCustomA");
        if (!sb.morphA) {
          mSelA.value = "";
          mCusA.style.display = "none";
          mCusA.value = "";
        } else if (STANDARD_MORPHS.includes(sb.morphA)) {
          mSelA.value = sb.morphA;
          mCusA.style.display = "none";
          mCusA.value = "";
        } else {
          mSelA.value = "CUSTOM";
          mCusA.style.display = "block";
          mCusA.value = sb.customMorphA || sb.morphA;
        }

        const mSelB = document.getElementById("sbMorphB");
        const mCusB = document.getElementById("sbMorphCustomB");
        if (!sb.morphB) {
          mSelB.value = "";
          mCusB.style.display = "none";
          mCusB.value = "";
        } else if (STANDARD_MORPHS.includes(sb.morphB)) {
          mSelB.value = sb.morphB;
          mCusB.style.display = "none";
          mCusB.value = "";
        } else {
          mSelB.value = "CUSTOM";
          mCusB.style.display = "block";
          mCusB.value = sb.customMorphB || sb.morphB;
        }

        renderSandboxHetTags("A");
        renderSandboxHetTags("B");
        renderSandboxResults();
      }

      function renderSandboxResults() {
        const container = document.getElementById("sandboxResultsContainer");
        if (!container) return;

        const sb = state.sandbox;
        const rawMorphA = sb.morphA === "CUSTOM" ? sb.customMorphA.trim() : sb.morphA;
        const rawMorphB = sb.morphB === "CUSTOM" ? sb.customMorphB.trim() : sb.morphB;

        if (!rawMorphA || !rawMorphB) {
          container.innerHTML = `
            <div class="empty-state" style="padding:26px 16px;">
              <p style="font-weight:700; color:var(--text-main); margin-bottom:4px;">Pilih Morph Induk 1 dan Induk 2 Terlebih Dahulu</p>
              <p style="font-size:0.82rem;">Tentukan morph (serta gen het jika ada) pada kedua induk di atas, atau klik salah satu tombol <strong>Contoh Cepat</strong> untuk melihat hasil prediksi anakan.</p>
            </div>
          `;
          return;
        }

        const effHetA = sb.hetsA.length > 0 ? sb.hetsA.join(", ") : "-";
        const effHetB = sb.hetsB.length > 0 ? sb.hetsB.join(", ") : "-";

        const virtualParentA = { id: "", name: "Induk 1", morph: rawMorphA, het: effHetA, sireId: "", damId: "", customMode: ((document.querySelector("#sbModeA .active") || { dataset: {} }).dataset.v || "dom") };
        const virtualParentB = { id: "", name: "Induk 2", morph: rawMorphB, het: effHetB, sireId: "", damId: "", customMode: ((document.querySelector("#sbModeB .active") || { dataset: {} }).dataset.v || "dom") };

        const regMap = window.GT_MORPH_REG || {};
        const warnWho = [["Induk 1", sb.morphA, rawMorphA], ["Induk 2", sb.morphB, rawMorphB]].filter(x => x[1] === "CUSTOM" && !regMap[x[2].toLowerCase()]).map(x => x[0]);
        const customWarn = warnWho.length ? `<div class="inbreeding-alert" style="margin-bottom:12px;">⚠️ <strong>${warnWho.join(" &amp; ")}</strong> memakai morph yang diketik sendiri. Hasilnya mengikuti pola pewarisan pilihanmu (belum terverifikasi), jadi anggap sebagai perkiraan.</div>` : "";
        const simResult = simulateOffspringGenetics(virtualParentA, virtualParentB);
        const outcomes = simResult.outcomes;

        container.innerHTML = `
          <div class="simulator-box" style="margin-top:0;">
            <div class="sim-header">
              <h4>📊 Hasil Prediksi Anakan (Joey) per Kelahiran</h4>
              <span style="font-size:0.75rem; color:#1e40af; font-weight:700;">Total ${outcomes.length} kemungkinan kombinasi genetik</span>
            </div>

            ${customWarn}
            <div class="sim-pair-banner">
              <div class="sim-parent-box">
                <span style="font-size:0.69rem; font-weight:700; color:var(--male); text-transform:uppercase;">Induk 1 (♂)</span>
                <span class="sim-parent-title">${escapeHTML(rawMorphA)}</span>
                <span class="sim-parent-sub">Het: ${escapeHTML(effHetA)}</span>
              </div>
              <div style="font-size:1.15rem; font-weight:800; color:#e11d48; text-align:center;">&times;</div>
              <div class="sim-parent-box">
                <span style="font-size:0.69rem; font-weight:700; color:var(--female); text-transform:uppercase;">Induk 2 (♀)</span>
                <span class="sim-parent-title">${escapeHTML(rawMorphB)}</span>
                <span class="sim-parent-sub">Het: ${escapeHTML(effHetB)}</span>
              </div>
            </div>

            <div class="sim-results-grid">
              ${outcomes.map(o => `
                <div class="sim-outcome-card">
                  <div class="sim-pct-row">
                    <span class="sim-morph-title">${escapeHTML(o.morph)}</span>
                    <span class="sim-pct-badge">${o.pct}%</span>
                  </div>
                  <div class="sim-het-desc">Gen Bawaan: ${escapeHTML(o.het)}</div>
                    ${window.gtMorphPattern ? window.gtMorphPattern(o.morph) : ""}
                  ${o.note ? `<div class="sim-gen-note">${escapeHTML(o.note)}</div>` : ""}
                  <div class="sim-bar-bg">
                    <div class="sim-bar-fill" style="width:${Math.min(100, o.pct)}%;"></div>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        `;
      }

      function addSandboxHet(side) {
        const pct = document.getElementById(side === "A" ? "sbHetPctA" : "sbHetPctB").value;
        const geneSel = document.getElementById(side === "A" ? "sbHetGeneA" : "sbHetGeneB");
        const customInput = document.getElementById(side === "A" ? "sbHetCustomA" : "sbHetCustomB");

        let geneName = geneSel.value;
        if (geneName === "CUSTOM") {
          geneName = customInput.value.trim();
        }
        if (!geneName) {
          showToast("Pilih atau ketik gen het terlebih dahulu.");
          return;
        }

        const label = `${pct} ${geneName}`;
        const targetArr = side === "A" ? state.sandbox.hetsA : state.sandbox.hetsB;
        if (targetArr.some(h => h.toLowerCase() === label.toLowerCase())) {
          showToast("Gen het tersebut sudah ada.");
          return;
        }

        targetArr.push(label);
        geneSel.value = "";
        customInput.value = "";
        customInput.style.display = "none";

        renderSandboxHetTags(side);
        renderSandboxResults();
      }

      function applySandboxPreset(presetKey) {
        const sb = state.sandbox;
        if (presetKey === "mos_plat") {
          sb.morphA = "Mosaic"; sb.customMorphA = ""; sb.hetsA = ["100% Het Platinum"];
          sb.morphB = "Platinum"; sb.customMorphB = ""; sb.hetsB = [];
        } else if (presetKey === "crem_mos_plat") {
          sb.morphA = "Cremino"; sb.customMorphA = ""; sb.hetsA = [];
          sb.morphB = "Mosaic"; sb.customMorphB = ""; sb.hetsB = ["100% Het Platinum"];
        } else if (presetKey === "crem_leu") {
          sb.morphA = "Cremino"; sb.customMorphA = ""; sb.hetsA = [];
          sb.morphB = "Leucistic"; sb.customMorphB = ""; sb.hetsB = [];
        } else if (presetKey === "platleu_x_platleu") {
          sb.morphA = "Plat-Leu"; sb.customMorphA = ""; sb.hetsA = [];
          sb.morphB = "Plat-Leu"; sb.customMorphB = ""; sb.hetsB = [];
        } else if (presetKey === "double_het") {
          sb.morphA = "Classic Grey"; sb.customMorphA = ""; sb.hetsA = ["100% Het Leucistic", "100% Het Cremino"];
          sb.morphB = "Classic Grey"; sb.customMorphB = ""; sb.hetsB = ["100% Het Leucistic", "100% Het Cremino"];
        }
        syncSandboxControlsFromState();
      }

      function renderTable() {
        const tbody = document.getElementById("tableBody");
        const list = getFilteredGliders();
        if (list.length === 0) {
          tbody.innerHTML = `<tr><td colspan="11" style="text-align:center; padding:24px; color:var(--text-muted);">Belum ada data tercatat.</td></tr>`;
          return;
        }

        tbody.innerHTML = list.map(g => {
          const sire = getGliderById(g.sireId);
          const dam = getGliderById(g.damId);
          const age = calculateDurationText(g.dob, g.dod);
          const lastW = (g.weights && g.weights.length > 0)
            ? [...g.weights].sort((a, b) => (b.date || "").localeCompare(a.date || ""))[0]
            : null;

          return `
            <tr>
              <td><strong>${escapeHTML(g.name)}</strong></td>
              <td>${g.cage ? escapeHTML(g.cage) : "-"}</td>
              <td>${escapeHTML(g.sex)}</td>
              <td>${escapeHTML(g.morph)}</td>
              <td>${escapeHTML(g.het || "-")}</td>
              <td>${formatDateID(g.dob)} ${age ? `<br><small style="color:var(--text-muted)">(${age})</small>` : ""}</td>
              <td>${lastW ? `${lastW.grams} gr` : "-"}</td>
              <td>${g.publicStatus === "available" ? `<span class="badge badge-public">Open Adopt</span>` : (g.publicStatus === "booked" ? `<span class="badge badge-age-warn">Booked</span>` : "Privat")}</td>
              <td>${sire ? escapeHTML(sire.name) : "-"}</td>
              <td>${dam ? escapeHTML(dam.name) : "-"}</td>
              <td>
                <div style="display:flex; gap:5px; flex-wrap:wrap;">
                  <button type="button" class="btn btn-secondary btn-xs" data-action="edit" data-id="${escapeHTML(g.id)}">Edit</button>
                  <button type="button" class="btn btn-purple-soft btn-xs" data-action="open-certificate" data-id="${escapeHTML(g.id)}">PDF</button>
                  <button type="button" class="btn btn-danger btn-xs" data-action="delete" data-id="${escapeHTML(g.id)}">Hapus</button>
                </div>
              </td>
            </tr>
          `;
        }).join("");
      }

      function setProfLogo(url) {
        document.getElementById("profLogoData").value = url || "";
        const img = document.getElementById("profLogoPreview");
        img.src = url || ""; img.style.display = url ? "block" : "none";
        document.getElementById("btnClearLogo").style.display = url ? "" : "none";
      }
      document.getElementById("profLogoInput").addEventListener("change", async (e) => {
        const f = e.target.files && e.target.files[0]; if (!f) return;
        try {
          const pk = await window.gtCrop(f, { square: true });
          if (!pk) { e.target.value = ""; return; }
          const c = await compressImageFileToDataURL(pk, 360, 0.85);
          let u = c;
          try { u = await uploadGliderPhoto(c); } catch (er) { showToast("Upload ke cloud gagal, logo disimpan lokal."); }
          setProfLogo(u);
        } catch (er) { showToast("Gagal membaca gambar."); }
        e.target.value = "";
      });
      document.getElementById("btnClearLogo").addEventListener("click", () => setProfLogo(""));
      function renderBrandLogo() {
        const el = document.getElementById("brandIcon"); if (!el) return;
        el.textContent = "";
        if (state.profile.logo) { const im = document.createElement("img"); im.src = state.profile.logo; im.alt = ""; el.appendChild(im); }
        else el.textContent = "🐾";
      }

      async function uploadGliderPhoto(dataUrl) {
        if (!sbClient || !currentUser) return dataUrl;
        const blob = await (await fetch(dataUrl)).blob();
        const path = `${currentUser.id}/${Date.now()}.jpg`;
        const { error } = await sbClient.storage.from("glider-photos").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
        if (error) throw error;
        return sbClient.storage.from("glider-photos").getPublicUrl(path).data.publicUrl;
      }

      function exportCsv() {
        const rows = [["Nama", "Kelamin", "Morph", "Het", "Kandang", "Lahir (OOP)", "Tgl Adopsi", "Status", "Tgl RIP", "Bapak", "Ibu", "Katalog", "Info Adopsi", "Berat Terakhir (gr)", "Tgl Timbang", "Catatan"]];
        state.gliders.forEach(g => {
          const lw = (g.weights || []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).pop();
          const sire = getGliderById(g.sireId), dam = getGliderById(g.damId);
          rows.push([g.name, g.sex, g.morph, g.het, g.cage, g.dob, g.adoptionDate, g.dod ? "RIP" : "Hidup", g.dod, sire ? sire.name : "", dam ? dam.name : "", g.publicStatus, g.adoptFee, lw ? lw.grams : "", lw ? lw.date : "", g.notes]);
        });
        const csv = "\ufeff" + rows.map(r => r.map(v => { let t = String(v == null ? "" : v); if (/^[=+\-@]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; }).join(",")).join("\r\n");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        a.download = "glidertree-koloni-" + new Date().toISOString().slice(0, 10) + ".csv";
        document.body.appendChild(a); a.click(); a.remove();
        showToast("File CSV diunduh (bisa dibuka di Excel).");
      }

      async function deleteMyAccount() {
        if (!sbClient || !currentUser || state.isGuestCatalogMode) return;
        const ok = await window.appTypeConfirm("Akun dan SEMUA datamu (glider, kandang, foto, katalog, postingan forum) akan dihapus selamanya dan tidak bisa dikembalikan.", "HAPUS");
        if (!ok) return;
        try {
          const bucket = sbClient.storage.from("glider-photos");
          const { data: files } = await bucket.list(currentUser.id, { limit: 1000 });
          if (files && files.length) await bucket.remove(files.map(f => `${currentUser.id}/${f.name}`));
          const { error } = await sbClient.rpc("delete_my_account");
          if (error) throw error;
          try { localStorage.removeItem(getLocalCacheKey()); } catch (e) {}
          try { await sbClient.auth.signOut(); } catch (e) {}
          showToast("Akun dihapus. Terima kasih sudah menggunakan GliderTree.");
          setTimeout(() => location.reload(), 1500);
        } catch (err) { console.error(err); showToast("Gagal menghapus akun. Coba lagi atau hubungi developer."); }
      }
      document.getElementById("btnDeleteAccount").addEventListener("click", deleteMyAccount);

      function maybeNotify() {
        try {
          if (!("Notification" in window) || Notification.permission !== "granted") return;
          const day = new Date().toISOString().slice(0, 10);
          if (localStorage.getItem("gt-notif-day") === day) return;
          const msgs = [];
          state.breedingLogs.filter(b => b.status !== "completed").forEach(b => {
            const est = b.eventType === "ip" ? addDaysToDateStr(b.eventDate, 65) : addDaysToDateStr(b.eventDate, 81);
            const d = getDaysDiffFromToday(est);
            if (d !== null && d >= 0 && d <= 3) { const s1 = getGliderById(b.sireId), m1 = getGliderById(b.damId); msgs.push(`OOP ${s1 ? s1.name : "?"} × ${m1 ? m1.name : "?"} ±${d} hari lagi`); }
          });
          ownGliders().forEach(g => {
            if (g.dod) return;
            const ref = g.adoptionDate || g.dob; if (!ref) return;
            const i = getDaysUntilNextAnniversary(ref);
            if (i && i.daysLeft === 0 && i.yearsCount > 0) msgs.push(`${g.name} berulang tahun ke-${i.yearsCount} 🎂`);
          });
          if (!msgs.length) return;
          localStorage.setItem("gt-notif-day", day);
          navigator.serviceWorker.ready.then(r => r.showNotification("GliderTree — Hari ini", { body: msgs.join("\n"), icon: "icons/icon-192.png", badge: "icons/icon-192.png" }));
        } catch (e) { /* abaikan */ }
      }
      document.getElementById("btnEnableNotif").addEventListener("click", async () => {
        if (!("Notification" in window)) return showToast("Browser ini belum mendukung notifikasi.");
        const perm = await Notification.requestPermission();
        showToast(perm === "granted" ? "Pengingat aktif! Muncul saat aplikasi dibuka." : "Izin notifikasi ditolak.");
        if (perm === "granted") maybeNotify();
      });

      function renderToday() {
        const host = document.getElementById("todayPanel");
        if (!host) return;
        const alive = ownGliders().filter(g => !g.dod);
        if (alive.length === 0) { host.style.display = "none"; return; }
        host.style.display = "";
        maybeNotify();
        const DAY = 86400000, now = Date.now();
        const weigh = alive.map(g => {
          const lw = (g.weights || []).map(w => w.date || "").sort().pop();
          return { g, days: lw ? Math.floor((now - new Date(lw).getTime()) / DAY) : null };
        }).filter(x => x.days === null || x.days > 30)
          .sort((a, b) => (b.days === null ? 9999 : b.days) - (a.days === null ? 9999 : a.days)).slice(0, 4);
        const warns = analyzeCages().reduce((n, c) => n + c.warnings.length, 0);
        const active = state.breedingLogs.filter(b => b.status !== "completed").length;
        const m = alive.filter(g => g.sex === "Jantan").length, f = alive.filter(g => g.sex === "Betina").length;
        host.innerHTML = `
          <div class="today-head"><h2>☀️ Hari ini di ${escapeHTML(state.profile.kennelName || "koloni Anda")}</h2>
            <div class="today-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-today="breed">+ Catat Kawin/IP</button></div></div>
          <div class="today-chips">
            <span class="today-chip"><b>${alive.length}</b> glider hidup</span>
            <span class="today-chip">♂ <b>${m}</b> · ♀ <b>${f}</b></span>
            <span class="today-chip ${warns ? "warn" : ""}"><b>${warns}</b> peringatan kandang</span>
            <span class="today-chip"><b>${active}</b> siklus kawin aktif</span>
          </div>
          <div class="today-weigh"><strong>⚖️ Perlu ditimbang</strong>
            ${weigh.length ? weigh.map(x => `<button type="button" class="today-pill" data-today="weigh" data-id="${escapeHTML(x.g.id)}">${escapeHTML(x.g.name)} <small>${x.days === null ? "belum pernah" : x.days + " hari"}</small></button>`).join("") : `<span class="today-ok">Semua glider sudah ditimbang dalam 30 hari terakhir ✓</span>`}
          </div>`;
      }
      document.getElementById("todayPanel").addEventListener("click", function (e) {
        const b = e.target.closest("[data-today]"); if (!b) return;
        if (b.dataset.today === "add") document.getElementById("btnAddGlider").click();
        else if (b.dataset.today === "breed") openBreedingModal();
        else if (b.dataset.today === "weigh") openHealthModal(b.dataset.id);
      });

      function syncCatalogFilters(items) {
        const sel = document.getElementById("catMorph"); if (!sel) return;
        const cur = sel.value || "ALL";
        const morphs = [...new Set(items.map(i => (i.morph || "").trim()).filter(Boolean))].sort();
        const html = '<option value="ALL">Semua Morph</option>' + morphs.map(x => `<option value="${escapeHTML(x)}">${escapeHTML(x)}</option>`).join("");
        if (sel.dataset.sig !== html) { sel.innerHTML = html; sel.dataset.sig = html; sel.value = morphs.includes(cur) ? cur : "ALL"; }
      }
      function filterCatalogItems(items) {
        const q = ((document.getElementById("catSearch") || {}).value || "").trim().toLowerCase();
        const mo = (document.getElementById("catMorph") || {}).value || "ALL";
        const sx = (document.getElementById("catSex") || {}).value || "ALL";
        return items.filter(it => (mo === "ALL" || (it.morph || "").trim() === mo) && (sx === "ALL" || it.sex === sx) &&
          (!q || `${it.name} ${it.morph} ${it.het} ${it.kennelName} ${it.city}`.toLowerCase().includes(q)));
      }
      ["input", "change"].forEach(ev => document.getElementById("catalogFilters").addEventListener(ev, renderPublicCatalog));

      function renderAll() {
        const kName = state.profile.kennelName || "Tama Exotics";
        document.getElementById("headerKennelBadge").textContent = kName;
        const heroKennelEl = document.getElementById("heroKennelName");
        if (heroKennelEl) heroKennelEl.textContent = kName;
        renderOnboardingGuide();
        document.body.classList.toggle("has-data", state.gliders.length > 0);
        renderBrandLogo();
        renderToday();
        renderReminders();
        renderStats();
        renderCards();
        renderTable();
        renderOpsTab();
        renderGlobalPedigree();
        syncSandboxControlsFromState();
        renderPublicCatalog();
      }

      function switchTab(tabName) {
        state.activeTab = tabName;
        document.querySelectorAll(".tab-btn").forEach(btn => {
          btn.classList.toggle("active", btn.dataset.tab === tabName);
        });
        document.querySelectorAll(".tab-panel").forEach(panel => {
          panel.classList.toggle("active", panel.id === `tab-${tabName}`);
        });

        const isCatalog = (tabName === "catalog") || state.isGuestCatalogMode;
        document.getElementById("btnOpenProfileModal").style.display = isCatalog ? "none" : "flex";
        const divEl = document.querySelector("#accountDropdown .dropdown-divider");
        if (divEl) divEl.style.display = isCatalog ? "none" : "block";

        if (state.isGuestCatalogMode) {
          document.getElementById("headerKennelBadge").style.display = "none";
        }

        if (tabName === "tree" && state.genViewMode === "pedigree") {
          requestAnimationFrame(drawGlobalConnectors);
        }
      }

      function populateParentDropdowns(excludeId = "") {
        const sireSelect = document.getElementById("fieldSire");
        const damSelect = document.getElementById("fieldDam");

        const males = state.gliders.filter(g => g.id !== excludeId && g.sex !== "Betina");
        const females = state.gliders.filter(g => g.id !== excludeId && g.sex !== "Jantan");

        sireSelect.innerHTML = `<option value="">-- Tidak Diketahui / Induk Luar --</option>` +
          males.map(m => `<option value="${escapeHTML(m.id)}">${escapeHTML(m.name)} (${escapeHTML(m.morph)})</option>`).join("");

        damSelect.innerHTML = `<option value="">-- Tidak Diketahui / Induk Luar --</option>` +
          females.map(f => `<option value="${escapeHTML(f.id)}">${escapeHTML(f.name)} (${escapeHTML(f.morph)})</option>`).join("");
      }

      function renderModalHetTags() {
        const container = document.getElementById("hetSelectedTags");
        if (state.modalHets.length === 0) {
          container.innerHTML = `<span class="het-empty-hint">Non-Het (Belum ada gen het dipilih)</span>`;
          return;
        }
        container.innerHTML = state.modalHets.map((item, idx) => `
          <span class="het-tag">
            ${escapeHTML(item)}
            <button type="button" class="het-tag-remove" data-remove-het="${idx}" title="Hapus Het">&times;</button>
          </span>
        `).join("");
      }

      function addHetTagFromPicker() {
        const pct = document.getElementById("hetPctSelect").value;
        const geneSel = document.getElementById("hetGeneSelect").value;
        const customInput = document.getElementById("hetGeneCustom");

        let geneName = geneSel;
        if (geneSel === "CUSTOM") {
          geneName = customInput.value.trim();
        }

        if (!geneName) {
          showToast("Pilih atau ketik gen het terlebih dahulu.");
          return;
        }

        const label = `${pct} ${geneName}`;
        const exists = state.modalHets.some(h => h.toLowerCase() === label.toLowerCase());
        if (exists) {
          showToast("Het tersebut sudah ditambahkan.");
          return;
        }

        state.modalHets.push(label);
        renderModalHetTags();

        document.getElementById("hetGeneSelect").value = "";
        customInput.value = "";
        customInput.style.display = "none";
      }

      function updateInbreedingNotice() {
        const sireId = document.getElementById("fieldSire").value;
        const damId = document.getElementById("fieldDam").value;
        const box = document.getElementById("inbreedingWarningBox");
        const warning = checkLinebreedingWarning(sireId, damId);
        if (warning) {
          box.style.display = "block";
          box.innerHTML = `<div class="inbreeding-alert">${escapeHTML(warning)}</div>`;
        } else {
          box.style.display = "none";
          box.innerHTML = "";
        }
      }

      function compressImageFileToDataURL(file, maxDim = 420, quality = 0.78) {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = function (ev) {
            const img = new Image();
            img.onload = function () {
              let w = img.width;
              let h = img.height;
              if (w > maxDim || h > maxDim) {
                if (w > h) {
                  h = Math.round((h * maxDim) / w);
                  w = maxDim;
                } else {
                  w = Math.round((w * maxDim) / h);
                  h = maxDim;
                }
              }
              const canvas = document.createElement("canvas");
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext("2d");
              ctx.drawImage(img, 0, 0, w, h);
              resolve(canvas.toDataURL("image/jpeg", quality));
            };
            img.onerror = reject;
            img.src = ev.target.result;
          };
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      }

      function setModalPhotoPreview(dataUrl) {
        const hidden = document.getElementById("fieldPhotoData");
        const img = document.getElementById("fieldPhotoPreview");
        const btnClear = document.getElementById("btnClearPhoto");
        hidden.value = dataUrl || "";
        if (dataUrl) {
          img.src = dataUrl;
          img.style.display = "block";
          btnClear.style.display = "inline-flex";
        } else {
          img.src = "";
          img.style.display = "none";
          btnClear.style.display = "none";
        }
      }

      // Dropdown kandang: isian tetap disimpan di #fieldCage
      function syncCageSelect() {
        const input = document.getElementById("fieldCage");
        const select = document.getElementById("fieldCageSelect");
        const current = input.value.trim();
        const cages = Array.from(new Set(ownGliders().map(g => (g.cage || "").trim())
          .concat("Kandang Pair 1", "Kandang Pair 2", "Kandang Joey Sapihan", "Kandang Karantina", current)
          .filter(Boolean))).sort();
        select.innerHTML = `<option value="">-- Belum masuk kandang --</option>` +
          cages.map(c => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join("") +
          `<option value="__new__">+ Kandang baru...</option>`;
        select.value = current;
        input.style.display = "none";
        select.onchange = () => {
          const isNew = select.value === "__new__";
          input.value = isNew ? "" : select.value;
          input.style.display = isNew ? "" : "none";
          if (isNew) input.focus();
        };
      }

      function openModal(glider = null) {
        const modal = document.getElementById("gliderModal");
        const title = document.getElementById("modalTitle");
        const form = document.getElementById("gliderForm");
        const morphSelect = document.getElementById("fieldMorphSelect");
        const morphCustom = document.getElementById("fieldMorphCustom");
        const hetGeneCustom = document.getElementById("hetGeneCustom");
        const adoptGroup = document.getElementById("adoptPriceGroup");

        form.reset();
        morphCustom.style.display = "none";
        hetGeneCustom.style.display = "none";
        adoptGroup.style.display = "none";
        setModalPhotoPreview("");

        const excludeId = glider ? glider.id : "";
        populateParentDropdowns(excludeId);

        if (glider) {
          title.textContent = `Edit Data: ${glider.name}`;
          document.getElementById("fieldId").value = glider.id;
          document.getElementById("fieldName").value = glider.name || "";
          document.getElementById("fieldSex").value = glider.sex || "Belum Diketahui";
          document.getElementById("fieldCage").value = glider.cage || "";
          document.getElementById("fieldPublicStatus").value = glider.publicStatus || "private";
          document.getElementById("fieldAdoptFee").value = glider.adoptFee || "";
          if (glider.publicStatus === "available" || glider.publicStatus === "booked") {
            adoptGroup.style.display = "flex";
          }
          setModalPhotoPreview(glider.photoData || "");

          if (STANDARD_MORPHS.includes(glider.morph)) {
            morphSelect.value = glider.morph;
          } else if (glider.morph) {
            morphSelect.value = "CUSTOM";
            morphCustom.style.display = "block";
            morphCustom.value = glider.morph;
          } else {
            morphSelect.value = "Classic Grey";
          }

          state.modalHets = parseHetString(glider.het);
          renderModalHetTags();

          document.getElementById("fieldDob").value = glider.dob || "";
          document.getElementById("fieldAdoptionDate").value = glider.adoptionDate || "";
          document.getElementById("fieldDod").value = glider.dod || "";
          document.getElementById("fieldSire").value = glider.sireId || "";
          document.getElementById("fieldDam").value = glider.damId || "";
          document.getElementById("fieldNotes").value = glider.notes || "";
        } else {
          title.textContent = "Tambah Data Sugar Glider";
          document.getElementById("fieldId").value = "";
          morphSelect.value = "Classic Grey";
          state.modalHets = [];
          renderModalHetTags();
        }

        updateInbreedingNotice();
        syncCageSelect();
        modal.classList.add("open");
      }

      function closeModal() {
        document.getElementById("gliderModal").classList.remove("open");
      }

      function handleSaveGlider(e) {
        e.preventDefault();
        const id = document.getElementById("fieldId").value;
        const name = document.getElementById("fieldName").value.trim();
        const sex = document.getElementById("fieldSex").value;
        const cage = document.getElementById("fieldCage").value.trim();
        const publicStatus = document.getElementById("fieldDod").value ? "private" : document.getElementById("fieldPublicStatus").value;
        const adoptFee = document.getElementById("fieldAdoptFee").value.trim();
        const photoData = document.getElementById("fieldPhotoData").value;

        const morphSelectVal = document.getElementById("fieldMorphSelect").value;
        const morphCustomVal = document.getElementById("fieldMorphCustom").value.trim();
        const morph = morphSelectVal === "CUSTOM" ? (morphCustomVal || "Lainnya") : morphSelectVal;

        const het = state.modalHets.length > 0 ? state.modalHets.join(", ") : "-";

        const dob = document.getElementById("fieldDob").value;
        const adoptionDate = document.getElementById("fieldAdoptionDate").value;
        const dod = document.getElementById("fieldDod").value;
        const sireId = document.getElementById("fieldSire").value;
        const damId = document.getElementById("fieldDam").value;
        const notes = document.getElementById("fieldNotes").value.trim();

        if (!name) return;

        if (id) {
          const idx = state.gliders.findIndex(g => g.id === id);
          if (idx !== -1) {
            state.gliders[idx] = {
              ...state.gliders[idx],
              name, sex, cage, publicStatus, adoptFee, photoData, morph, het, dob, adoptionDate, dod, sireId, damId, notes
            };
          }
          showToast(`Data ${name} diperbarui`);
        } else {
          const newId = "sg-" + Date.now();
          state.gliders.push({
            id: newId,
            originId: newGliderCode(),
            name, sex, cage, publicStatus, adoptFee, photoData, morph, het, dob, adoptionDate, dod, sireId, damId,
            weights: [],
            medicalLogs: [],
            notes
          });
          showToast(`${name} ditambahkan ke koloni`);
        }

        saveState();
        closeModal();
        renderAll();
      }

      async function handleDeleteGlider(id) {
        const g = getGliderById(id);
        if (!g) return;
        const snap = JSON.parse(JSON.stringify({ gliders: state.gliders, sel: state.selectedGlobalId, mate: state.simulatedMateId }));

        state.gliders = state.gliders.filter(item => item.id !== id);
        state.gliders.forEach(item => {
          if (item.sireId === id) item.sireId = "";
          if (item.damId === id) item.damId = "";
        });

        if (state.selectedGlobalId === id) state.selectedGlobalId = "";
        if (state.simulatedMateId === id) state.simulatedMateId = "";

        saveState();
        renderAll();
        window.gtUndoToast(`${g.name} dihapus`, function () {
          state.gliders = snap.gliders; state.selectedGlobalId = snap.sel; state.simulatedMateId = snap.mate;
          saveState(); renderAll(); showToast(`${g.name} dikembalikan`);
        });
      }

      function openBreedingModal() {
        const sireSel = document.getElementById("brSire");
        const damSel = document.getElementById("brDam");

        const males = ownGliders().filter(g => !g.dod && g.sex === "Jantan");
        const females = ownGliders().filter(g => !g.dod && g.sex === "Betina");

        sireSel.innerHTML = males.map(m => `<option value="${escapeHTML(m.id)}">♂ ${escapeHTML(m.name)} (${escapeHTML(m.morph)})</option>`).join("");
        damSel.innerHTML = females.map(f => `<option value="${escapeHTML(f.id)}">♀ ${escapeHTML(f.name)} (${escapeHTML(f.morph)})</option>`).join("");

        document.getElementById("brDate").value = new Date().toISOString().slice(0, 10);
        document.getElementById("brNotes").value = "";
        document.getElementById("breedingModal").classList.add("open");
      }

      function openProfileModal() {
        document.getElementById("profKennelName").value = state.profile.kennelName || "";
        document.getElementById("profCity").value = state.profile.city || "";
        document.getElementById("profWhatsapp").value = state.profile.whatsapp || "";
        setProfLogo(state.profile.logo || "");
        document.getElementById("profileModal").classList.add("open");
      }

      function openTransferModal(gliderId) {
        const g = getGliderById(gliderId);
        if (!g) return;
        document.getElementById("transferGliderId").value = g.id;
        document.getElementById("transferTargetEmail").value = "";
        document.getElementById("transferDescText").innerHTML =
          `Anda akan mentransfer salinan resmi silsilah <strong>${escapeHTML(g.name)} (${escapeHTML(g.morph)})</strong> beserta data 2 generasi leluhurnya ke akun GliderTree adopter.`;
        document.getElementById("transferModal").classList.add("open");
      }

      // ================= KOTAK MASUK TRANSFER =================
      // Simpan data silsilah untuk verifikasi, lalu tempel QR di sertifikat
      function certSnapshot(x, depth) {
        return x ? {
          name: x.name, sex: x.sex, morph: x.morph, het: x.het, dob: x.dob, code: x.originId,
          sire: depth ? certSnapshot(getGliderById(x.sireId), depth - 1) : null,
          dam: depth ? certSnapshot(getGliderById(x.damId), depth - 1) : null
        } : null;
      }

      // Cabut sertifikat glider yang dihapus/diadopsi, dan perbarui data yang sudah diedit
      const sentSnapshots = new Map();
      async function refreshCertificates() {
        const { data, error } = await sbClient.from("pedigree_certificates")
          .select("cert_code, glider_id").eq("owner_id", currentUser.id).eq("is_active", true);
        if (error) throw error;
        for (const c of data) {
          const g = getGliderById(c.glider_id);
          let patch = { is_active: false };
          if (g && !isArsip(g)) {
            const snapshot = certSnapshot(g, 2);
            const json = JSON.stringify(snapshot);
            if (sentSnapshots.get(c.cert_code) === json) continue;
            sentSnapshots.set(c.cert_code, json);
            patch = { snapshot, glider_name: g.name.slice(0, 80), morph: (g.morph || "").slice(0, 120) };
          }
          const r = await sbClient.from("pedigree_certificates")
            .update({ ...patch, updated_at: new Date().toISOString() }).eq("cert_code", c.cert_code);
          if (r.error) throw r.error;
        }
      }

      // 5. Beri tahu pengirim saat transfernya dijawab (dicek tiap 1 menit)
      let sentTimer = null;
      async function checkSentTransfers() {
        if (!currentUser || document.hidden) return;
        fetchInbox().catch(e => console.warn("Inbox:", e));
        const { data, error } = await sbClient.from("pedigree_transfers")
          .select("id, status, recipient_email, glider_bundle")
          .eq("sender_id", currentUser.id).in("status", ["accepted", "rejected"]);
        if (error) return;
        const key = "gt-sent-seen-" + currentUser.id;
        const seen = JSON.parse(localStorage.getItem(key) || "null");
        localStorage.setItem(key, JSON.stringify(data.map(t => t.id)));
        const fresh = seen ? data.filter(t => !seen.includes(t.id)) : [];
        if (!fresh.length) return;
        localStorage.setItem(unreadKey(), Number(localStorage.getItem(unreadKey()) || 0) + fresh.length);
        updateBadge();
        if (fresh.some(t => t.status === "accepted")) { await syncTransferredOut(); renderAll(); }
        showToast(fresh.map(t => `${(t.glider_bundle[0] || {}).name} ${t.status === "accepted" ? "diterima" : "ditolak"} oleh ${t.recipient_email}`).join("; "));
      }
      function watchSentTransfers() {
        clearInterval(sentTimer);
        checkSentTransfers();
        sentTimer = setInterval(checkSentTransfers, 60000);
      }

      async function publishCertificate(g) {
        const area = document.querySelector("#certificateRenderArea .cert-footer");
        if (!area || !sbClient || !currentUser || !window.QRCode) return;
        const code = `${g.originId || legacyGliderCode(g)}-${currentUser.id.slice(0, 4).toUpperCase()}`;
        const { error } = await sbClient.from("pedigree_certificates").upsert({
          cert_code: code, owner_id: currentUser.id, glider_id: g.id,
          kennel_name: (state.profile.kennelName || "Breeder GliderTree").slice(0, 80),
          glider_name: g.name.slice(0, 80), morph: (g.morph || "").slice(0, 120),
          snapshot: certSnapshot(g, 2), is_active: true, updated_at: new Date().toISOString()
        });
        if (error) return showToast("QR verifikasi gagal dibuat: " + error.message);
        const box = document.createElement("div");
        box.style.cssText = "text-align:center; font-size:10px;";
        new QRCode(box, { text: `${location.origin}${location.pathname}?verify=${code}`, width: 84, height: 84 });
        box.insertAdjacentHTML("beforeend", `<div>Scan untuk verifikasi</div><button type="button" class="btn btn-danger btn-xs no-print-cert">Cabut sertifikat</button>`);
        box.querySelector("button").onclick = async () => {
          if (!(await appConfirm("Cabut sertifikat ini? Hasil scan menjadi tidak berlaku sampai sertifikat dibuka lagi.", "Cabut"))) return;
          const r = await sbClient.from("pedigree_certificates").update({ is_active: false }).eq("cert_code", code);
          if (r.error) return showToast("Gagal mencabut: " + r.error.message);
          box.remove();
          showToast("Sertifikat dicabut.");
        };
        area.appendChild(box);
      }

      // Angka lonceng = transfer masuk yang menunggu + balasan transfer yang belum dilihat
      let incomingCount = 0;
      const unreadKey = () => "gt-unread-" + currentUser.id;
      function updateBadge() {
        const total = incomingCount + Number(localStorage.getItem(unreadKey()) || 0);
        document.querySelector(".inbox-count").textContent = total ? (total > 9 ? "9+" : total) : "";
      }

      async function fetchInbox() {
        const { data, error } = await sbClient
          .from("pedigree_transfers")
          .select("id, sender_kennel, note, glider_bundle, created_at")
          .eq("recipient_id", currentUser.id)
          .eq("status", "pending")
          .order("created_at", { ascending: false });
        if (error) throw error;
        incomingCount = data.length;
        updateBadge();
        return data;
      }

      async function renderInbox() {
        const list = document.getElementById("inboxList");
        list.textContent = "Memuat...";
        try {
          const rows = await fetchInbox();
          list.innerHTML = rows.map(t => {
            const g = t.glider_bundle[0] || {};
            return `<div style="border:1px solid var(--text-muted); border-radius:12px; padding:12px; margin-bottom:10px;">
              <strong>${escapeHTML(g.name || "Tanpa nama")} (${escapeHTML(g.morph || "-")})</strong>
              <div style="font-size:0.82rem;">Dari: ${escapeHTML(t.sender_kennel)} · ${new Date(t.created_at).toLocaleDateString("id-ID")} · ${t.glider_bundle.length} data silsilah</div>
              <div style="display:flex; gap:8px; margin-top:8px;">
                <button type="button" class="btn btn-primary btn-sm" data-inbox="accept" data-tid="${escapeHTML(t.id)}">Terima</button>
                <button type="button" class="btn btn-secondary btn-sm" data-inbox="reject" data-tid="${escapeHTML(t.id)}">Tolak</button>
              </div>
            </div>`;
          }).join("") || "Belum ada transfer masuk yang menunggu.";
          const sent = await sbClient.from("pedigree_transfers")
            .select("id, recipient_email, status, glider_bundle, created_at")
            .eq("sender_id", currentUser.id).order("created_at", { ascending: false }).limit(10);
          if (sent.error) throw sent.error;
          const label = { pending: "Menunggu", accepted: "Diterima", rejected: "Ditolak", cancelled: "Dibatalkan" };
          list.innerHTML += `<h3 style="margin:14px 0 8px;">Terkirim</h3>` + (sent.data.map(t => `
            <div style="border-top:1px solid var(--text-muted); padding:8px 0; font-size:0.85rem;">
              <strong>${escapeHTML((t.glider_bundle[0] || {}).name || "-")}</strong> ke ${escapeHTML(t.recipient_email)}
              · ${new Date(t.created_at).toLocaleDateString("id-ID")} · <strong>${label[t.status] || ""}</strong>
              ${t.status === "pending" ? `<button type="button" class="btn btn-secondary btn-xs" data-inbox="cancel" data-tid="${escapeHTML(t.id)}">Batalkan</button>` : ""}
            </div>`).join("") || "Belum pernah mengirim.");
        } catch (err) {
          list.textContent = "Gagal memuat kotak masuk: " + err.message;
        }
      }

      async function respondTransfer(id, action) {
        const buttons = document.querySelectorAll("#inboxList button");
        buttons.forEach(b => b.disabled = true);
        if (action === "cancel") {
          const { data, error } = await sbClient.from("pedigree_transfers")
            .update({ status: "cancelled", responded_at: new Date().toISOString() })
            .eq("id", id).eq("status", "pending").select("id");
          if (error) alert("Gagal membatalkan: " + error.message);
          else showToast(data.length ? "Transfer dibatalkan." : "Transfer sudah diproses penerima.");
          return renderInbox();
        }
        try {
          if (action === "accept") {
            // Simpan dulu perubahan lokal agar tidak hilang saat koloni dimuat ulang
            clearTimeout(cloudSaveTimer);
            if (!(await pushStateToCloud())) throw new Error("Data lokal belum tersimpan ke cloud. Cek koneksi lalu coba lagi.");
          }
          const { error } = await sbClient.rpc("respond_pedigree_transfer", { p_transfer_id: id, p_action: action });
          if (error) throw error;
          if (action === "accept") {
            // Muat ulang agar data baru tidak tertimpa simpanan berikutnya
            if (!(await loadStateFromCloud())) {
              alert("Transfer diterima, tetapi gagal memuat ulang. Muat ulang halaman sebelum mengubah data apa pun.");
              return;
            }
            renderAll();
          }
          showToast(action === "accept" ? "Silsilah diterima dan masuk ke koloni." : "Transfer ditolak.");
        } catch (err) {
          alert("Gagal memproses transfer: " + err.message);
        }
        await renderInbox();
      }

      async function handleTransferSubmit(e) {
        e.preventDefault();
        if (!sbClient || !currentUser) return;
        const gliderId = document.getElementById("transferGliderId").value;
        const targetEmail = document.getElementById("transferTargetEmail").value.trim().toLowerCase();
        const g = getGliderById(gliderId);
        if (!g || !targetEmail) return;

        const btn = document.getElementById("btnSubmitTransfer");
        btn.disabled = true;
        btn.textContent = "Mengirim...";

        try {
          ensureGliderCodes();
          saveState();
          const bundle = [];
          const addedIds = new Set();
          const addWithAncestors = (obj, depth) => {
            if (!obj || addedIds.has(obj.id) || depth > 2) return;
            addedIds.add(obj.id);
            bundle.push({
              ...obj,
              cage: depth === 0 ? "Adopsi Baru" : `Arsip Leluhur (${state.profile.kennelName})`,
              publicStatus: "private",
              transferredTo: "",
              notes: "", weights: [], medicalLogs: [], adoptFee: "", doneOut: [],
              arsip: depth > 0
            });
            if (obj.sireId) addWithAncestors(getGliderById(obj.sireId), depth + 1);
            if (obj.damId) addWithAncestors(getGliderById(obj.damId), depth + 1);
          };
          addWithAncestors(g, 0);

          const names = bundle.slice(1).map(x => x.name).join(", ") || "tidak ada";
          if (!(await appConfirm(`Kirim ${g.name} ke ${targetEmail}? Leluhur yang ikut: ${names}. Catatan, berat, medis, dan biaya tidak ikut.`, "Kirim"))) return;

          const { error } = await sbClient.rpc("request_pedigree_transfer", {
            p_recipient_email: targetEmail,
            p_glider_bundle: bundle,
            p_sender_kennel: state.profile.kennelName || "Breeder GliderTree"
          });

          if (error) throw error;

          document.getElementById("transferModal").classList.remove("open");
          showToast(`Silsilah ${g.name} terkirim ke ${targetEmail}. Menunggu diterima di Kotak Masuk Transfer.`);
        } catch (err) {
          console.error("Transfer error:", err);
          alert("Gagal mentransfer silsilah: " + (err.message || "Pastikan email penerima sudah terdaftar di GliderTree."));
        } finally {
          btn.disabled = false;
          btn.textContent = "Kirim Silsilah Sekarang";
        }
      }

      function exportJSON() {
        const payload = {
          exportedAt: new Date().toISOString(),
          profile: state.profile,
          breedingLogs: state.breedingLogs,
          gliders: state.gliders
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `glider-tree-backup-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast("File backup JSON berhasil diunduh");
      }

      function importJSON(file) {
        const reader = new FileReader();
        reader.onload = function (ev) {
          try {
            const parsed = JSON.parse(ev.target.result);
            let importedGliders = null;
            if (Array.isArray(parsed)) {
              importedGliders = parsed;
            } else if (parsed && Array.isArray(parsed.gliders)) {
              importedGliders = parsed.gliders;
            }

            if (!importedGliders) throw new Error("Format JSON tidak valid");

            state.gliders = importedGliders.map((item, idx) => normalizeGliderRecord(item, idx));
            if (parsed && Array.isArray(parsed.breedingLogs)) {
              state.breedingLogs = parsed.breedingLogs;
            }
            if (parsed && parsed.profile) {
              state.profile = { ...state.profile, ...parsed.profile };
            }

            state.selectedGlobalId = "";
            state.simulatedMateId = "";
            saveState();
            renderAll();
            showToast(`Berhasil mengimpor ${state.gliders.length} data Sugar Glider`);
          } catch (err) {
            alert("Gagal mengimpor file JSON: " + err.message);
          }
        };
        reader.readAsText(file);
      }

      function initEventListeners() {
        const btnAccMenu = document.getElementById("btnAccountMenu");
        const accDropdown = document.getElementById("accountDropdown");
        btnAccMenu.addEventListener("click", (e) => {
          e.stopPropagation();
          accDropdown.classList.toggle("open");
        });
        document.addEventListener("click", () => {
          accDropdown.classList.remove("open");
        });

        document.getElementById("btnToggleGuide").addEventListener("click", () => {
          state.forceShowGuide = !state.forceShowGuide;
          try { localStorage.removeItem(GUIDE_DISMISSED_KEY); } catch (e) {}
          renderOnboardingGuide();
        });

        document.getElementById("btnDismissGuide").addEventListener("click", () => {
          state.forceShowGuide = false;
          try { localStorage.setItem(GUIDE_DISMISSED_KEY, "1"); } catch (e) {}
          document.getElementById("onboardingCard").style.display = "none";
        });

        document.getElementById("btnStep1Add").addEventListener("click", () => openModal(null));
        document.getElementById("btnStep2Tree").addEventListener("click", () => switchTab("tree"));
        document.getElementById("btnStep3Ops").addEventListener("click", () => switchTab("ops"));

        document.getElementById("btnModeLogin").addEventListener("click", () => {
          document.getElementById("btnModeLogin").classList.add("active");
          document.getElementById("btnModeRegister").classList.remove("active");
          document.getElementById("authLoginForm").style.display = "block";
          document.getElementById("authRegisterForm").style.display = "none";
          document.getElementById("authErrorBox").classList.remove("show");
          document.getElementById("authSuccessBox").classList.remove("show");
        });

        document.getElementById("btnModeRegister").addEventListener("click", () => {
          document.getElementById("btnModeRegister").classList.add("active");
          document.getElementById("btnModeLogin").classList.remove("active");
          document.getElementById("authRegisterForm").style.display = "block";
          document.getElementById("authLoginForm").style.display = "none";
          document.getElementById("authErrorBox").classList.remove("show");
          document.getElementById("authSuccessBox").classList.remove("show");
        });

        document.getElementById("btnOpenPublicGuest").addEventListener("click", async () => {
          await enterGuestCatalogMode();
        });

        // ===== LOGIN / DAFTAR DENGAN GOOGLE (Supabase OAuth) =====
        const btnGoogle = document.getElementById("btnGoogleLogin");
        const btnGoogleLabel = document.getElementById("btnGoogleLabel");
        const GOOGLE_LABEL_DEFAULT = "Lanjutkan dengan Google";

        function resetGoogleButton() {
          btnGoogle.disabled = false;
          btnGoogleLabel.textContent = GOOGLE_LABEL_DEFAULT;
        }

        btnGoogle.addEventListener("click", async () => {
          const errBox = document.getElementById("authErrorBox");
          const okBox = document.getElementById("authSuccessBox");
          errBox.classList.remove("show");
          okBox.classList.remove("show");

          if (!sbClient) {
            errBox.textContent = "Library Supabase gagal dimuat. Periksa koneksi internet Anda.";
            errBox.classList.add("show");
            return;
          }
          if (window.location.protocol === "file:") {
            errBox.textContent = "Login Google tidak bisa dipakai saat file dibuka langsung dari komputer (file://). Buka lewat alamat web (https://) yang sudah didaftarkan di Supabase.";
            errBox.classList.add("show");
            return;
          }

          btnGoogle.disabled = true;
          btnGoogleLabel.textContent = "Mengalihkan ke Google...";

          try {
            const { error } = await sbClient.auth.signInWithOAuth({
              provider: "google",
              options: {
                // kembali ke halaman ini (tanpa query/hash lama)
                redirectTo: window.location.origin + window.location.pathname,
                // selalu tampilkan pilihan akun Google
                queryParams: { prompt: "select_account" }
              }
            });
            if (error) throw error;
            // Berhasil: browser otomatis dialihkan ke halaman Google.
          } catch (err) {
            errBox.textContent = "Gagal login dengan Google: " + (err && err.message ? err.message : "terjadi kesalahan.");
            errBox.classList.add("show");
            resetGoogleButton();
          }
        });

        // Tombol Back dari halaman Google (bfcache) -> aktifkan lagi tombolnya
        window.addEventListener("pageshow", (ev) => {
          if (ev.persisted) resetGoogleButton();
        });

        document.getElementById("authLoginForm").addEventListener("submit", async (e) => {
          e.preventDefault();
          const errBox = document.getElementById("authErrorBox");
          const btnSubmit = document.getElementById("btnAuthSubmit");
          errBox.classList.remove("show");

          const rawUser = document.getElementById("authUsername").value;
          const password = document.getElementById("authPassword").value;
          const email = resolveLoginEmail(rawUser);

          if (!email || !password) return;
          if (!sbClient) {
            errBox.textContent = "Library Supabase gagal dimuat. Periksa koneksi internet Anda.";
            errBox.classList.add("show");
            return;
          }

          btnSubmit.disabled = true;
          btnSubmit.textContent = "Memverifikasi akun...";

          try {
            const { data, error } = await sbClient.auth.signInWithPassword({
              email: email,
              password: password
            });

            if (error) throw error;

            document.getElementById("btnLogout").textContent = "🚪 Keluar Akun";
            unlockAppUI(data.user);
            await loadStateFromCloud();
            renderAll();
            showToast(`Selamat datang, ${extractDisplayUsername(data.user.email)}!`);
          } catch (err) {
            errBox.textContent = err.message === "Invalid login credentials"
              ? "Username/email atau password salah. Silakan periksa kembali."
              : ("Gagal login: " + err.message);
            errBox.classList.add("show");
          } finally {
            btnSubmit.disabled = false;
            btnSubmit.textContent = "Masuk";
          }
        });

        document.getElementById("authRegisterForm").addEventListener("submit", async (e) => {
          e.preventDefault();
          const errBox = document.getElementById("authErrorBox");
          const okBox = document.getElementById("authSuccessBox");
          const btnReg = document.getElementById("btnRegSubmit");
          errBox.classList.remove("show");
          okBox.classList.remove("show");

          const kennelName = document.getElementById("regKennelName").value.trim();
          const email = document.getElementById("regEmail").value.trim().toLowerCase();
          const whatsapp = document.getElementById("regWhatsapp").value.trim();
          const password = document.getElementById("regPassword").value;

          if (!sbClient) return;
          btnReg.disabled = true;
          btnReg.textContent = "Mendaftarkan akun...";

          try {
            const { data, error } = await sbClient.auth.signUp({
              email,
              password,
              options: {
                data: {
                  kennel_name: kennelName,
                  whatsapp: whatsapp
                }
              }
            });

            if (error) throw error;

            if (data.session && data.user) {
              document.getElementById("btnLogout").textContent = "🚪 Keluar Akun";
              unlockAppUI(data.user);
              await loadStateFromCloud();
              renderAll();
              showToast(`Akun breeder ${kennelName} berhasil dibuat!`);
            } else {
              okBox.textContent = "Pendaftaran berhasil! Silakan cek inbox email Anda untuk konfirmasi atau langsung login.";
              okBox.classList.add("show");
            }
          } catch (err) {
            errBox.textContent = "Gagal mendaftar: " + err.message;
            errBox.classList.add("show");
          } finally {
            btnReg.disabled = false;
            btnReg.textContent = "Buat Akun Breeder";
          }
        });

        document.getElementById("btnLogout").addEventListener("click", async () => {
          if (state.isGuestCatalogMode) {
            if (window.history && window.history.replaceState) {
              window.history.replaceState({}, document.title, window.location.pathname);
            }
            lockAppUI();
            return;
          }
          if (!(await appConfirm("Keluar dari akun GliderTree Cloud?", "Keluar"))) return;
          if (sbClient) {
            await sbClient.auth.signOut();
          }
          lockAppUI();
          showToast("Anda telah keluar dari akun.");
        });

        document.getElementById("mainTabs").addEventListener("click", (e) => {
          const btn = e.target.closest(".tab-btn");
          if (btn && btn.dataset.tab) {
            switchTab(btn.dataset.tab);
            if (btn.dataset.tab === "catalog") {
              fetchPublicCatalog().then(() => renderPublicCatalog());
            }
          }
        });

        document.querySelectorAll("[data-colony-view]").forEach(btn => {
          btn.addEventListener("click", () => {
            const mode = btn.dataset.colonyView;
            state.colonyViewMode = mode;
            document.querySelectorAll("[data-colony-view]").forEach(b => b.classList.toggle("active", b === btn));
            document.getElementById("cardsViewWrapper").style.display = mode === "cards" ? "block" : "none";
            document.getElementById("tableViewWrapper").style.display = mode === "table" ? "block" : "none";
          });
        });

        document.querySelectorAll("[data-gen-mode]").forEach(btn => {
          btn.addEventListener("click", () => {
            const mode = btn.dataset.genMode;
            state.genViewMode = mode;
            document.querySelectorAll("[data-gen-mode]").forEach(b => b.classList.toggle("active", b === btn));
            document.getElementById("pedigreeSubPanel").style.display = mode === "pedigree" ? "block" : "none";
            document.getElementById("sandboxSubPanel").style.display = mode === "sandbox" ? "block" : "none";
            if (mode === "pedigree") {
              requestAnimationFrame(drawGlobalConnectors);
            }
          });
        });

        document.getElementById("btnToggleLegend").addEventListener("click", () => {
          state.showLegend = !state.showLegend;
          document.getElementById("treeLegendBar").style.display = state.showLegend ? "flex" : "none";
        });

        document.getElementById("searchInput").addEventListener("input", (e) => {
          state.searchQuery = e.target.value;
          renderCards();
          renderTable();
        });
        document.getElementById("filterMorph").addEventListener("change", (e) => {
          state.filterMorph = e.target.value;
          renderCards();
          renderTable();
        });
        document.getElementById("filterCage").addEventListener("change", (e) => {
          state.filterCage = e.target.value;
          renderCards();
          renderTable();
        });
        document.getElementById("filterSex").addEventListener("change", (e) => {
          state.filterSex = e.target.value;
          renderCards();
          renderTable();
        });
        document.getElementById("filterStatus").addEventListener("change", (e) => {
          state.filterStatus = e.target.value;
          renderCards();
          renderTable();
        });

        document.getElementById("plannerSelect").addEventListener("change", (e) => {
          state.selectedGlobalId = e.target.value;
          state.simulatedMateId = "";
          renderGlobalPedigree();
        });

        document.getElementById("btnClearSelection").addEventListener("click", () => {
          state.selectedGlobalId = "";
          state.simulatedMateId = "";
          renderGlobalPedigree();
        });

        document.getElementById("chkHideRipGlobal").addEventListener("change", (e) => {
          state.hideRipGlobal = e.target.checked;
          renderGlobalPedigree();
        });

        document.getElementById("sbMorphA").addEventListener("change", (e) => {
          state.sandbox.morphA = e.target.value;
          document.getElementById("sbMorphCustomA").style.display = e.target.value === "CUSTOM" ? "block" : "none";
          renderSandboxResults();
        });
        document.getElementById("sbMorphCustomA").addEventListener("input", (e) => {
          state.sandbox.customMorphA = e.target.value;
          renderSandboxResults();
        });
        document.getElementById("sbHetGeneA").addEventListener("change", (e) => {
          document.getElementById("sbHetCustomA").style.display = e.target.value === "CUSTOM" ? "block" : "none";
        });
        document.getElementById("btnSbAddHetA").addEventListener("click", () => addSandboxHet("A"));

        document.getElementById("sbMorphB").addEventListener("change", (e) => {
          state.sandbox.morphB = e.target.value;
          document.getElementById("sbMorphCustomB").style.display = e.target.value === "CUSTOM" ? "block" : "none";
          renderSandboxResults();
        });
        document.getElementById("sbMorphCustomB").addEventListener("input", (e) => {
          state.sandbox.customMorphB = e.target.value;
          renderSandboxResults();
        });
        document.getElementById("sbHetGeneB").addEventListener("change", (e) => {
          document.getElementById("sbHetCustomB").style.display = e.target.value === "CUSTOM" ? "block" : "none";
        });
        document.getElementById("btnSbAddHetB").addEventListener("click", () => addSandboxHet("B"));

        document.getElementById("btnSbSwap").addEventListener("click", () => {
          const sb = state.sandbox;
          [sb.morphA, sb.morphB] = [sb.morphB, sb.morphA];
          [sb.customMorphA, sb.customMorphB] = [sb.customMorphB, sb.customMorphA];
          [sb.hetsA, sb.hetsB] = [sb.hetsB, sb.hetsA];
          syncSandboxControlsFromState();
        });

        document.getElementById("btnSandboxReset").addEventListener("click", () => {
          state.sandbox = {
            morphA: "",
            customMorphA: "",
            hetsA: [],
            morphB: "",
            customMorphB: "",
            hetsB: []
          };
          syncSandboxControlsFromState();
        });

        document.getElementById("sandboxSubPanel").addEventListener("click", (e) => {
          const presetBtn = e.target.closest("[data-preset]");
          if (presetBtn) {
            applySandboxPreset(presetBtn.dataset.preset);
            return;
          }
          const remBtn = e.target.closest("[data-sb-remove-het]");
          if (remBtn) {
            const [side, idxStr] = remBtn.dataset.sbRemoveHet.split(":");
            const idx = parseInt(idxStr, 10);
            if (side === "A") state.sandbox.hetsA.splice(idx, 1);
            else state.sandbox.hetsB.splice(idx, 1);
            renderSandboxHetTags(side);
            renderSandboxResults();
          }
        });

        document.getElementById("appMain").addEventListener("click", (e) => {
          const target = e.target.closest("[data-action]");
          if (!target) return;
          const action = target.dataset.action;
          const id = target.dataset.id;

          if (["edit", "delete", "open-health", "open-certificate", "open-transfer"].includes(action) && isArsip(getGliderById(id))) {
            return showToast("Data arsip: hanya bisa dilihat di silsilah.");
          }

          if (action === "quick-add-top") {
            openModal(null);
          } else if (action === "edit") {
            const g = getGliderById(id);
            if (g) openModal(g);
          } else if (action === "delete") {
            handleDeleteGlider(id);
          } else if (action === "open-health") {
            openHealthModal(id);
          } else if (action === "open-certificate") {
            openCertificateModal(id);
          } else if (action === "open-transfer") {
            openTransferModal(id);
          } else if (action === "focus-global") {
            state.selectedGlobalId = id;
            state.simulatedMateId = "";
            state.genViewMode = "pedigree";
            document.querySelectorAll("[data-gen-mode]").forEach(b => b.classList.toggle("active", b.dataset.genMode === "pedigree"));
            document.getElementById("pedigreeSubPanel").style.display = "block";
            document.getElementById("sandboxSubPanel").style.display = "none";
            switchTab("tree");
            renderGlobalPedigree();
          } else if (action === "toggle-global-node") {
            state.selectedGlobalId = (state.selectedGlobalId === id) ? "" : id;
            state.simulatedMateId = "";
            renderGlobalPedigree();
          } else if (action === "simulate-mate") {
            state.simulatedMateId = id;
            renderBreedingAdvisor(getGliderById(state.selectedGlobalId));
            const simEl = document.querySelector(".simulator-box");
            if (simEl) simEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
          } else if (action === "complete-breeding") {
            const idx = state.breedingLogs.findIndex(b => b.id === id);
            if (idx !== -1) {
              state.breedingLogs[idx].status = "completed";
              saveState();
              renderAll();
              showToast("Status siklus breeding ditandai sudah OOP.");
            }
          } else if (action === "delete-breeding") {
            state.breedingLogs = state.breedingLogs.filter(b => b.id !== id);
            saveState();
            renderAll();
            showToast("Catatan breeding dihapus.");
          }
        });

        document.getElementById("btnOpenBreedingModal").addEventListener("click", openBreedingModal);
        document.getElementById("btnQuickAssignCage").addEventListener("click", () => {
          switchTab("cards");
          showToast("Klik tombol 'Edit' pada kartu glider untuk mengatur kandangnya.");
        });

        document.getElementById("btnRefreshCatalog").addEventListener("click", async () => {
          await fetchPublicCatalog();
          renderPublicCatalog();
          showToast("Katalog publik diperbarui.");
        });
        document.getElementById("btnCopyCatalogLink").addEventListener("click", () => {
          const catalogUrl = `${window.location.origin}${window.location.pathname}?page=katalog`;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(catalogUrl).then(() => {
              showToast("Link Katalog Publik (?page=katalog) berhasil disalin!");
            }).catch(() => {
              appCopyFallback(catalogUrl);
            });
          } else {
            appCopyFallback(catalogUrl);
          }
        });

        document.getElementById("btnAddGlider").addEventListener("click", () => openModal(null));
        document.getElementById("btnCloseModal").addEventListener("click", closeModal);
        document.getElementById("btnCancelModal").addEventListener("click", closeModal);
        document.getElementById("gliderForm").addEventListener("submit", handleSaveGlider);

        document.getElementById("fieldPhotoInput").addEventListener("change", async (e) => {
          const file = e.target.files[0];
          if (!file) return;
          try {
            const picked = await window.gtCrop(file);
            if (!picked) { e.target.value = ""; return; }
            const compressed = await compressImageFileToDataURL(picked, 640, 0.8);
            let finalUrl = compressed;
            try { finalUrl = await uploadGliderPhoto(compressed); }
            catch (upErr) { console.warn(upErr); showToast("Upload ke cloud gagal, foto disimpan di data lokal."); }
            setModalPhotoPreview(finalUrl);
          } catch (err) {
            showToast("Gagal memproses foto.");
          }
        });

        document.getElementById("btnClearPhoto").addEventListener("click", () => {
          document.getElementById("fieldPhotoInput").value = "";
          setModalPhotoPreview("");
        });

        document.getElementById("fieldPublicStatus").addEventListener("change", (e) => {
          document.getElementById("adoptPriceGroup").style.display =
            (e.target.value === "available" || e.target.value === "booked") ? "flex" : "none";
        });

        document.getElementById("fieldMorphSelect").addEventListener("change", (e) => {
          const customInput = document.getElementById("fieldMorphCustom");
          if (e.target.value === "CUSTOM") {
            customInput.style.display = "block";
            customInput.focus();
          } else {
            customInput.style.display = "none";
          }
        });

        document.getElementById("hetGeneSelect").addEventListener("change", (e) => {
          const customInput = document.getElementById("hetGeneCustom");
          if (e.target.value === "CUSTOM") {
            customInput.style.display = "block";
            customInput.focus();
          } else {
            customInput.style.display = "none";
          }
        });

        document.getElementById("btnAddHet").addEventListener("click", addHetTagFromPicker);

        document.getElementById("hetSelectedTags").addEventListener("click", (e) => {
          const btn = e.target.closest("[data-remove-het]");
          if (!btn) return;
          const idx = parseInt(btn.dataset.removeHet, 10);
          if (!isNaN(idx)) {
            state.modalHets.splice(idx, 1);
            renderModalHetTags();
          }
        });

        document.getElementById("fieldSire").addEventListener("change", updateInbreedingNotice);
        document.getElementById("fieldDam").addEventListener("change", updateInbreedingNotice);

        document.getElementById("btnCloseHealthModal").addEventListener("click", () => {
          document.getElementById("healthModal").classList.remove("open");
        });

        document.getElementById("weightForm").addEventListener("submit", (e) => {
          e.preventDefault();
          const gid = document.getElementById("healthGliderId").value;
          const g = getGliderById(gid);
          if (!g) return;
          const date = document.getElementById("wDate").value;
          const grams = parseFloat(document.getElementById("wGrams").value);
          const note = document.getElementById("wNote").value.trim();
          if (!date || isNaN(grams)) return;

          if (!Array.isArray(g.weights)) g.weights = [];
          g.weights.push({ date, grams, note });
          document.getElementById("wGrams").value = "";
          document.getElementById("wNote").value = "";
          saveState();
          renderHealthModalContent(g);
          renderAll();
          showToast("Timbangan dicatat!");
        });

        document.getElementById("medicalForm").addEventListener("submit", (e) => {
          e.preventDefault();
          const gid = document.getElementById("healthGliderId").value;
          const g = getGliderById(gid);
          if (!g) return;
          const date = document.getElementById("mDate").value;
          const title = document.getElementById("mTitle").value.trim();
          const detail = document.getElementById("mDetail").value.trim();
          if (!date || !title) return;

          if (!Array.isArray(g.medicalLogs)) g.medicalLogs = [];
          g.medicalLogs.push({ date, title, detail });
          document.getElementById("mTitle").value = "";
          document.getElementById("mDetail").value = "";
          saveState();
          renderHealthModalContent(g);
          showToast("Catatan medis disimpan!");
        });

        document.getElementById("healthModal").addEventListener("click", (e) => {
          const delW = e.target.closest("[data-del-weight]");
          const delM = e.target.closest("[data-del-med]");
          const gid = document.getElementById("healthGliderId").value;
          const g = getGliderById(gid);
          if (!g) return;

          if (delW) {
            const idxDesc = parseInt(delW.dataset.delWeight, 10);
            const sortedDesc = [...(g.weights || [])].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
            sortedDesc.splice(idxDesc, 1);
            g.weights = sortedDesc;
            saveState();
            renderHealthModalContent(g);
            renderAll();
          } else if (delM) {
            const idxDesc = parseInt(delM.dataset.delMed, 10);
            const sortedDesc = [...(g.medicalLogs || [])].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
            sortedDesc.splice(idxDesc, 1);
            g.medicalLogs = sortedDesc;
            saveState();
            renderHealthModalContent(g);
          }
        });

        document.getElementById("btnCloseBreedingModal").addEventListener("click", () => {
          document.getElementById("breedingModal").classList.remove("open");
        });
        document.getElementById("btnCancelBreedingModal").addEventListener("click", () => {
          document.getElementById("breedingModal").classList.remove("open");
        });
        document.getElementById("breedingForm").addEventListener("submit", (e) => {
          e.preventDefault();
          const sireId = document.getElementById("brSire").value;
          const damId = document.getElementById("brDam").value;
          const eventType = document.getElementById("brEventType").value;
          const eventDate = document.getElementById("brDate").value;
          const notes = document.getElementById("brNotes").value.trim();

          if (!sireId || !damId || !eventDate) return;
          state.breedingLogs.push({
            id: "br-" + Date.now(),
            sireId,
            damId,
            eventType,
            eventDate,
            notes,
            status: "active"
          });
          saveState();
          document.getElementById("breedingModal").classList.remove("open");
          renderAll();
          showToast("Jadwal breeding & estimasi OOP berhasil disimpan!");
        });

        const closeCert = () => {
          document.body.classList.remove("printing-certificate");
          document.getElementById("certificateModal").classList.remove("open");
        };
        document.getElementById("btnCloseCertModal").addEventListener("click", closeCert);
        document.getElementById("btnCloseCertFooter").addEventListener("click", closeCert);
        document.getElementById("btnPrintCertificate").addEventListener("click", () => {
          document.body.classList.add("printing-certificate");
          window.print();
          setTimeout(() => document.body.classList.remove("printing-certificate"), 600);
        });

        document.getElementById("btnOpenProfileModal").addEventListener("click", openProfileModal);
        document.getElementById("btnCloseProfileModal").addEventListener("click", () => {
          document.getElementById("profileModal").classList.remove("open");
        });
        document.getElementById("btnCancelProfileModal").addEventListener("click", () => {
          document.getElementById("profileModal").classList.remove("open");
        });
        document.getElementById("profileForm").addEventListener("submit", (e) => {
          e.preventDefault();
          state.profile.kennelName = document.getElementById("profKennelName").value.trim() || "Tama Exotics";
          state.profile.city = document.getElementById("profCity").value.trim();
          state.profile.whatsapp = document.getElementById("profWhatsapp").value.trim().replace(/[^0-9]/g, "");
          state.profile.logo = document.getElementById("profLogoData").value;
          saveState();
          document.getElementById("profileModal").classList.remove("open");
          renderAll();
          showToast("Profil Kennel berhasil diperbarui!");
        });

        document.getElementById("btnCloseTransferModal").addEventListener("click", () => {
          document.getElementById("transferModal").classList.remove("open");
        });
        document.getElementById("btnCancelTransferModal").addEventListener("click", () => {
          document.getElementById("transferModal").classList.remove("open");
        });
        document.getElementById("transferForm").addEventListener("submit", handleTransferSubmit);
        document.getElementById("btnOpenInbox").addEventListener("click", () => {
          if (!sbClient || !currentUser) return showToast("Login dulu untuk melihat kotak masuk.");
          document.getElementById("inboxModal").classList.add("open");
          localStorage.removeItem(unreadKey());
          updateBadge();
          renderInbox();
        });
        document.getElementById("btnCloseInbox").addEventListener("click", () => {
          document.getElementById("inboxModal").classList.remove("open");
        });
        document.getElementById("inboxList").addEventListener("click", e => {
          const b = e.target.closest("[data-inbox]");
          if (b) respondTransfer(b.dataset.tid, b.dataset.inbox);
        });

        window.addEventListener("resize", () => {
          if (state.activeTab === "tree" && state.genViewMode === "pedigree") {
            drawGlobalConnectors();
          }
        });
      }

      function registerPwaManifest() {
        try {
          const manifestObj = {
            name: "GliderTree — Sugar Glider Colony & Genetics",
            short_name: "GliderTree",
            start_url: ".",
            display: "standalone",
            background_color: "#f8fafc",
            theme_color: "#2563eb",
            description: "Catatan koloni, kandang, genetika, dan sertifikat pedigree Sugar Glider"
          };
          const blob = new Blob([JSON.stringify(manifestObj)], { type: "application/manifest+json" });
          const manifestURL = URL.createObjectURL(blob);
          const linkEl = document.querySelector('link[rel="manifest"]');
          if (linkEl) linkEl.setAttribute("href", manifestURL);
        } catch (err) {
          console.warn("PWA dynamic manifest skipped:", err);
        }
      }

      document.addEventListener("DOMContentLoaded", async () => {
        registerPwaManifest();
        initEventListeners();

        const topSearch = document.getElementById("topBarSearchInput");
        const mainSearch = document.getElementById("searchInput");
        if (topSearch && mainSearch) {
          topSearch.addEventListener("input", (e) => {
            mainSearch.value = e.target.value;
            state.searchQuery = e.target.value;
            if (state.activeTab !== "cards") switchTab("cards");
            renderCards();
            renderTable();
          });
          mainSearch.addEventListener("input", (e) => {
            topSearch.value = e.target.value;
          });
        }

        const heroBtnAdd = document.getElementById("btnHeroAddGlider");
        if (heroBtnAdd) {
          heroBtnAdd.addEventListener("click", () => openModal(null));
        }
        const heroBtnSim = document.getElementById("btnHeroOpenSim");
        if (heroBtnSim) {
          heroBtnSim.addEventListener("click", () => {
            switchTab("tree");
          });
        }

        document.querySelectorAll("[data-ed-nav]").forEach(btn => {
          btn.addEventListener("click", () => {
            const target = btn.dataset.edNav;
            if (target === "sandbox") {
              switchTab("tree");
              const sbBtn = document.querySelector('[data-gen-mode="sandbox"]');
              if (sbBtn) sbBtn.click();
            } else {
              switchTab(target);
            }
          });
        });

        const btnFooterProfile = document.getElementById("btnFooterProfile");
        if (btnFooterProfile) {
          btnFooterProfile.addEventListener("click", () => {
            const profBtn = document.getElementById("btnOpenProfileModal");
            if (profBtn) profBtn.click();
          });
        }

        const urlParams = new URLSearchParams(window.location.search);
        const pageParam = (urlParams.get("page") || urlParams.get("mode") || "").toLowerCase();
        const isCatalogLink = pageParam === "katalog" || pageParam === "catalog" || window.location.hash.toLowerCase() === "#katalog";

        // Deteksi kembalinya user dari halaman login Google (token/error ada di URL)
        const oauthHashParams = new URLSearchParams((window.location.hash || "").replace(/^#/, ""));
        const oauthError = urlParams.get("error_description") || oauthHashParams.get("error_description") || "";
        const returningFromOAuth = !!(oauthError || oauthHashParams.get("access_token"));
        const finishOAuthReturn = () => {
          document.getElementById("authSuccessBox").classList.remove("show");
          try {
            window.history.replaceState({}, document.title, window.location.pathname);
          } catch (e) { /* abaikan */ }
        };
        if (returningFromOAuth && !oauthError) {
          const okBox = document.getElementById("authSuccessBox");
          okBox.textContent = "Memproses login Google...";
          okBox.classList.add("show");
        }

        if (window.supabase && typeof window.supabase.createClient === "function") {
          sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

          if (isCatalogLink) {
            await enterGuestCatalogMode();
            return;
          }

          const { data } = await sbClient.auth.getSession();
          if (data && data.session && data.session.user) {
            unlockAppUI(data.session.user);
            await loadStateFromCloud();
            renderAll();
            if (returningFromOAuth) {
              finishOAuthReturn();
              showToast(`Selamat datang, ${extractDisplayUsername(data.session.user.email)}!`);
            }
          } else {
            lockAppUI();
            if (returningFromOAuth) {
              finishOAuthReturn();
              const errBox = document.getElementById("authErrorBox");
              errBox.textContent = "Login dengan Google belum berhasil" + (oauthError ? ": " + oauthError : ". Silakan coba lagi.");
              errBox.classList.add("show");
            }
          }
        } else {
          document.getElementById("authErrorBox").textContent = "Gagal memuat SDK Supabase. Periksa koneksi internet Anda.";
          document.getElementById("authErrorBox").classList.add("show");
        }
      });
    })();
  