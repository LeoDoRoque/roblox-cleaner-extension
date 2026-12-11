window.RFC_CONFIG = {
  key: "amigos",
  title: "friTitle",
  fabLabel: "friFab",
  fabBottom: 70,
  color: "#1f9d55",
  noun: "friNoun",
  roundIcons: true,
  delay: 800,
  removeLabel: "friRemove",
  emptyText: "friEmpty",
  confirmText: "friConfirm",

  async load(userId, api, progress) {
    // 1) Friend IDs (paginated endpoint; falls back to the older one)
    let ids = [];
    try {
      let cursor = "";
      do {
        const data = await api.rjson(
          `https://friends.roblox.com/v1/users/${userId}/friends/find?limit=50` +
            (cursor ? `&cursor=${encodeURIComponent(cursor)}` : "")
        );
        for (const f of data.PageItems || data.pageItems || []) ids.push(f.id);
        progress(ids.length);
        cursor = data.NextCursor || data.nextCursor;
      } while (cursor);
    } catch (_) {
      const data = await api.rjson(`https://friends.roblox.com/v1/users/${userId}/friends`);
      ids = (data.data || []).map((f) => f.id);
    }

    // 2) Names in batches of 100
    const users = new Map();
    for (let i = 0; i < ids.length; i += 100) {
      const data = await api.rjson("https://users.roblox.com/v1/users", {
        method: "POST",
        body: JSON.stringify({ userIds: ids.slice(i, i + 100), excludeBannedUsers: false }),
      });
      for (const u of data.data || []) users.set(u.id, u);
    }

    return ids.map((id) => {
      const u = users.get(id) || {};
      return {
        id,
        name: u.displayName || u.name || api.t("friUser", id),
        sub: u.name ? `@${u.name}` : "",
        link: `https://www.roblox.com/users/${id}/profile`,
      };
    });
  },

  icons: (items, api) => api.loadThumbs(items, "v1/users/avatar-headshot", "userIds"),

  async remove(item, userId, api) {
    const res = await api.rfetch(`https://friends.roblox.com/v1/users/${item.id}/unfriend`, { method: "POST" });
    return res.ok;
  },
};
