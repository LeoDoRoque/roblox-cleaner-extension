window.RFC_CONFIG = {
  key: "grupos",
  title: "grpTitle",
  fabLabel: "grpFab",
  fabBottom: 120,
  color: "#c2410c",
  noun: "grpNoun",
  delay: 800,
  removeLabel: "grpRemove",
  emptyText: "grpEmpty",
  confirmText: "grpConfirm",

  async load(userId, api, progress) {
    const data = await api.rjson(`https://groups.roblox.com/v1/users/${userId}/groups/roles`);
    const list = (data.data || []).map(({ group, role }) => {
      const isOwner = (group.owner && group.owner.userId === userId) || (role && role.rank === 255);
      return {
        id: group.id,
        name: group.name,
        sub: `${role ? role.name : ""} · ${api.t("grpMembers", (group.memberCount || 0).toLocaleString(api.lang))}`,
        link: `https://www.roblox.com/communities/${group.id}`,
        // The owner can't just leave: ownership must be transferred first.
        disabled: isOwner,
        disabledReason: isOwner ? api.t("grpOwner") : "",
      };
    });
    progress(list.length);
    return list;
  },

  icons: (items, api) => api.loadThumbs(items, "v1/groups/icons", "groupIds"),

  async remove(item, userId, api) {
    const res = await api.rfetch(`https://groups.roblox.com/v1/groups/${item.id}/users/${userId}`, { method: "DELETE" });
    return res.ok;
  },
};
