window.RFC_CONFIG = {
  key: "favoritos",
  title: "favTitle",
  fabLabel: "favFab",
  fabBottom: 20,
  color: "#335fff",
  noun: "favNoun",
  removeLabel: "favRemove",
  emptyText: "favEmpty",
  confirmText: "favConfirm",

  async load(userId, api, progress) {
    const all = [];
    let cursor = "";
    do {
      const data = await api.rjson(
        `https://games.roblox.com/v2/users/${userId}/favorite/games?limit=50&sortOrder=Desc` +
          (cursor ? `&cursor=${encodeURIComponent(cursor)}` : "")
      );
      for (const g of data.data || []) {
        all.push({
          id: g.id,
          name: g.name || api.t("favNoName"),
          link: g.rootPlace ? `https://www.roblox.com/games/${g.rootPlace.id}` : null,
        });
      }
      progress(all.length);
      cursor = data.nextPageCursor;
    } while (cursor);
    return all;
  },

  icons: (items, api) => api.loadThumbs(items, "v1/games/icons", "universeIds"),

  async remove(item, userId, api) {
    const res = await api.rfetch(`https://games.roblox.com/v1/games/${item.id}/favorites`, {
      method: "POST",
      body: JSON.stringify({ isFavorited: false }),
    });
    return res.ok;
  },
};
