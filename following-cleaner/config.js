window.RFC_CONFIG = {
  key: "seguindo",
  title: "folTitle",
  fabLabel: "folFab",
  fabBottom: 170,
  color: "#7c3aed",
  noun: "folNoun",
  roundIcons: true,
  delay: 800,
  removeLabel: "folRemove",
  emptyText: "folEmpty",
  confirmText: "folConfirm",

  async load(userId, api, progress) {
    // 1) IDs of the people you follow (paginated)
    const ids = [];
    let cursor = "";
    do {
      const data = await api.rjson(
        `https://friends.roblox.com/v1/users/${userId}/followings?limit=50&sortOrder=Desc` +
          (cursor ? `&cursor=${encodeURIComponent(cursor)}` : "")
      );
      for (const u of data.data || []) ids.push(u.id);
      progress(ids.length);
      cursor = data.nextPageCursor;
    } while (cursor);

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
    const res = await api.rfetch(`https://friends.roblox.com/v1/users/${item.id}/unfollow`, { method: "POST" });
    return res.ok;
  },
};
