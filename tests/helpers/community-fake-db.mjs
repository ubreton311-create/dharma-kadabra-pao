/**
 * Doble de base de datos para los tests de la comunidad (Fase 2).
 *
 * Replica solo lo que usan `lib/community/*`: filtros escalares, `in`/`notIn`,
 * `OR`, cursores y los `include` reales del feed. No es un ORM: si una consulta
 * nueva usa una forma que aquí no existe, revienta a propósito (`fail`) para
 * que nadie pruebe contra un doble que miente.
 *
 * Las filas se declaran con la forma de Prisma (authorId, memberProfile
 * anidado, etc.). `now` fijo por defecto mantiene las ordenaciones estables.
 */

const fail = (message) => {
  throw new Error(`[fakeDb] ${message}`);
};

let counter = 0;
const nextId = (prefix) => `${prefix}-${++counter}`;

/* ------------------------------- filtros --------------------------------- */

function matchValue(value, condition) {
  if (condition === undefined) return true;
  if (condition === null) return value === null || value === undefined;
  if (condition instanceof Date) return value instanceof Date && value.getTime() === condition.getTime();
  if (Array.isArray(condition)) return condition.includes(value);

  if (typeof condition === "object") {
    if ("in" in condition) return condition.in.includes(value);
    if ("notIn" in condition) return !condition.notIn.includes(value);
    if ("not" in condition) return !matchValue(value, condition.not);
    fail(`condición no soportada: ${JSON.stringify(condition)}`);
  }

  return value === condition;
}

function matchWhere(row, where) {
  if (!where) return true;

  return Object.entries(where).every(([key, condition]) => {
    if (key === "OR") return condition.some((part) => matchWhere(row, part));
    if (key === "AND") return condition.every((part) => matchWhere(row, part));
    if (key === "NOT") return !matchWhere(row, condition);
    if (key === "memberships") {
      // `memberships: { some: { customerId } }` sobre un grupo.
      const wanted = condition.some ?? condition;
      return (row.memberships ?? []).some((membership) => matchWhere(membership, wanted));
    }
    return matchValue(row[key], condition);
  });
}

function applyData(row, data) {
  for (const [key, value] of Object.entries(data)) {
    if (value && typeof value === "object" && !(value instanceof Date)) {
      if ("increment" in value) {
        row[key] = (row[key] ?? 0) + value.increment;
        continue;
      }
      if ("decrement" in value) {
        row[key] = (row[key] ?? 0) - value.decrement;
        continue;
      }
      fail(`valor no soportado en ${key}: ${JSON.stringify(value)}`);
    }
    row[key] = value;
  }
  return row;
}

function sortRows(rows, orderBy) {
  if (!orderBy) return rows;
  const clauses = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...rows].sort((a, b) => {
    for (const clause of clauses) {
      const [field, direction] = Object.entries(clause)[0];
      const left = a[field] instanceof Date ? a[field].getTime() : a[field];
      const right = b[field] instanceof Date ? b[field].getTime() : b[field];
      if (left === right) continue;
      const factor = direction === "desc" ? -1 : 1;
      return left > right ? factor : -factor;
    }
    return 0;
  });
}

/* --------------------------------- base ---------------------------------- */

export function createCommunityDb(seed = {}) {
  const customers = seed.customers ?? [];
  const groups = (seed.groups ?? []).map((group) => ({
    description: "",
    coverUrl: null,
    visibility: "MEMBERS",
    memberCount: 0,
    createdAt: seed.now ?? new Date("2027-01-01T10:00:00Z"),
    ...group,
  }));
  const memberships = (seed.memberships ?? []).map((membership) => ({
    role: "MEMBER",
    joinedAt: seed.now ?? new Date("2027-01-01T10:00:00Z"),
    ...membership,
  }));
  const posts = (seed.posts ?? []).map((post) => ({
    visibility: "COMMUNITY",
    status: "PUBLISHED",
    commentCount: 0,
    reactionCount: 0,
    createdAt: seed.now ?? new Date("2027-01-01T10:00:00Z"),
    media: [],
    ...post,
  }));
  const comments = seed.comments ?? [];
  const reactions = seed.reactions ?? [];
  const saved = seed.saved ?? [];
  const reports = seed.reports ?? [];
  const blocks = seed.blocks ?? [];
  const notifications = seed.notifications ?? [];

  const profileOf = (customerId) => customers.find((row) => row.id === customerId)?.memberProfile ?? null;
  const authorOf = (customerId) => {
    const customer = customers.find((row) => row.id === customerId);
    if (!customer) return { id: customerId, name: "Cuenta borrada", memberProfile: null };
    return { id: customer.id, name: customer.name, memberProfile: customer.memberProfile ?? null };
  };

  const membershipsOf = (groupId) => memberships.filter((row) => row.groupId === groupId);

  function hydratePost(post, include, viewerId) {
    const row = { ...post };
    if (include?.author) row.author = authorOf(post.authorId);
    if (include?.group) row.group = groups.find((group) => group.id === post.groupId) ?? null;
    if (include?.media) row.media = [...(post.media ?? [])].sort((a, b) => a.position - b.position);
    if (include?.reactions) row.reactions = reactions.filter((r) => r.postId === post.id && r.customerId === viewerId);
    if (include?.savedBy) row.savedBy = saved.filter((s) => s.postId === post.id && s.customerId === viewerId);
    return row;
  }

  function hydrateGroup(group, include, viewerId) {
    const row = { ...group, memberships: membershipsOf(group.id) };
    if (include?.memberships?.where) {
      row.memberships = row.memberships.filter((membership) => matchWhere(membership, include.memberships.where));
    }
    void viewerId;
    return row;
  }

  const db = {
    __tables: { customers, groups, memberships, posts, comments, reactions, saved, reports, blocks, notifications },

    post: {
      async findMany({ where, include, orderBy, take, cursor, skip } = {}) {
        let rows = posts.filter((post) => matchWhere(post, where));
        rows = sortRows(rows, orderBy ?? [{ createdAt: "desc" }, { id: "desc" }]);
        if (cursor?.id) {
          const index = rows.findIndex((row) => row.id === cursor.id);
          if (index === -1) return [];
          rows = rows.slice(index + (skip ?? 1));
        }
        if (take) rows = rows.slice(0, take);
        return rows.map((row) => hydratePost(row, include, include?.reactions?.where?.customerId));
      },
      async findUnique({ where, include } = {}) {
        const row = where?.id ? posts.find((post) => post.id === where.id) : null;
        return row ? hydratePost(row, include, include?.reactions?.where?.customerId) : null;
      },
      async findFirst({ where, include } = {}) {
        const row = posts.find((post) => matchWhere(post, where)) ?? null;
        return row ? hydratePost(row, include, include?.reactions?.where?.customerId) : null;
      },
      async create({ data, include } = {}) {
        const { media, ...rest } = data;
        const post = {
          id: nextId("post"),
          status: "PUBLISHED",
          commentCount: 0,
          reactionCount: 0,
          createdAt: seed.now ?? new Date("2027-01-01T10:00:00Z"),
          media: (media?.create ?? []).map((item, index) => ({
            id: nextId("media"),
            position: item.position ?? index,
            alt: "",
            type: "IMAGE",
            ...item,
          })),
          ...rest,
        };
        posts.push(post);
        return hydratePost(post, include, include?.reactions?.where?.customerId);
      },
      async update({ where, data, include } = {}) {
        const post = posts.find((row) => row.id === where.id);
        if (!post) fail(`post.update sin fila: ${where.id}`);
        applyData(post, data);
        return hydratePost(post, include, include?.reactions?.where?.customerId);
      },
    },

    postMedia: {
      async createMany() {
        return { count: 0 };
      },
    },

    comment: {
      async findMany({ where, include, orderBy } = {}) {
        const rows = sortRows(
          comments.filter((comment) => matchWhere(comment, where)),
          orderBy ?? { createdAt: "asc" },
        );
        return rows.map((row) => (include?.author ? { ...row, author: authorOf(row.authorId) } : row));
      },
      async findUnique({ where, include } = {}) {
        const row = comments.find((comment) => comment.id === where?.id) ?? null;
        return row && include?.author ? { ...row, author: authorOf(row.authorId) } : row;
      },
      async create({ data, include } = {}) {
        const row = {
          id: nextId("comment"),
          status: "PUBLISHED",
          parentId: null,
          createdAt: seed.now ?? new Date("2027-01-01T10:00:00Z"),
          ...data,
        };
        comments.push(row);
        return include?.author ? { ...row, author: authorOf(row.authorId) } : row;
      },
      async update({ where, data } = {}) {
        const row = comments.find((comment) => comment.id === where.id);
        if (!row) fail(`comment.update sin fila: ${where.id}`);
        return applyData(row, data);
      },
    },

    reaction: {
      async findUnique({ where } = {}) {
        const key = where?.postId_customerId;
        if (!key) fail("reaction.findUnique espera postId_customerId");
        return (
          reactions.find((row) => row.postId === key.postId && row.customerId === key.customerId) ?? null
        );
      },
      async create({ data } = {}) {
        const row = { id: nextId("reaction"), createdAt: seed.now ?? new Date(), ...data };
        reactions.push(row);
        return row;
      },
      async update({ where, data } = {}) {
        const row = reactions.find((reaction) => reaction.id === where.id);
        if (!row) fail(`reaction.update sin fila: ${where.id}`);
        return applyData(row, data);
      },
      async delete({ where } = {}) {
        const index = reactions.findIndex((reaction) => reaction.id === where.id);
        if (index === -1) fail(`reaction.delete sin fila: ${where.id}`);
        return reactions.splice(index, 1)[0];
      },
      async deleteMany({ where } = {}) {
        const before = reactions.length;
        for (let index = reactions.length - 1; index >= 0; index -= 1) {
          if (matchWhere(reactions[index], where)) reactions.splice(index, 1);
        }
        return { count: before - reactions.length };
      },
    },

    savedPost: {
      async findUnique({ where } = {}) {
        const key = where?.postId_customerId;
        if (!key) fail("savedPost.findUnique espera postId_customerId");
        return saved.find((row) => row.postId === key.postId && row.customerId === key.customerId) ?? null;
      },
      async findMany({ where, orderBy } = {}) {
        return sortRows(saved.filter((row) => matchWhere(row, where)), orderBy);
      },
      async create({ data } = {}) {
        const row = { id: nextId("saved"), createdAt: seed.now ?? new Date(), ...data };
        saved.push(row);
        return row;
      },
      async deleteMany({ where } = {}) {
        const before = saved.length;
        for (let index = saved.length - 1; index >= 0; index -= 1) {
          if (matchWhere(saved[index], where)) saved.splice(index, 1);
        }
        return { count: before - saved.length };
      },
    },

    communityGroup: {
      async findMany({ where, include, orderBy } = {}) {
        const rows = sortRows(
          groups.filter((group) => matchWhere({ ...group, memberships: membershipsOf(group.id) }, where)),
          orderBy,
        );
        return rows.map((row) => hydrateGroup(row, include));
      },
      async findUnique({ where, include } = {}) {
        const row = where?.id
          ? groups.find((group) => group.id === where.id)
          : where?.slug
            ? groups.find((group) => group.slug === where.slug)
            : null;
        return row ? hydrateGroup(row, include) : null;
      },
      async findFirst({ where, include } = {}) {
        const row = groups.find((group) => matchWhere({ ...group, memberships: membershipsOf(group.id) }, where));
        return row ? hydrateGroup(row, include) : null;
      },
      async create({ data, include } = {}) {
        const { memberships: nested, ...rest } = data;
        const group = {
          id: nextId("group"),
          description: "",
          coverUrl: null,
          visibility: "MEMBERS",
          memberCount: 0,
          createdAt: seed.now ?? new Date("2027-01-01T10:00:00Z"),
          ...rest,
        };
        groups.push(group);
        for (const membership of nested?.create ? [nested.create] : []) {
          memberships.push({ id: nextId("membership"), groupId: group.id, role: "MEMBER", ...membership });
        }
        return hydrateGroup(group, include);
      },
      async update({ where, data, include } = {}) {
        const group = groups.find((row) => row.id === where.id);
        if (!group) fail(`communityGroup.update sin fila: ${where.id}`);
        applyData(group, data);
        return hydrateGroup(group, include);
      },
    },

    groupMembership: {
      async findUnique({ where } = {}) {
        const key = where?.groupId_customerId;
        if (!key) fail("groupMembership.findUnique espera groupId_customerId");
        return (
          memberships.find((row) => row.groupId === key.groupId && row.customerId === key.customerId) ?? null
        );
      },
      async findMany({ where } = {}) {
        return memberships.filter((row) => matchWhere(row, where));
      },
      async create({ data } = {}) {
        const row = { id: nextId("membership"), role: "MEMBER", joinedAt: seed.now ?? new Date(), ...data };
        memberships.push(row);
        return row;
      },
      async delete({ where } = {}) {
        const index = memberships.findIndex((row) => row.id === where.id);
        if (index === -1) fail(`groupMembership.delete sin fila: ${where.id}`);
        return memberships.splice(index, 1)[0];
      },
      async deleteMany({ where } = {}) {
        const before = memberships.length;
        for (let index = memberships.length - 1; index >= 0; index -= 1) {
          if (matchWhere(memberships[index], where)) memberships.splice(index, 1);
        }
        return { count: before - memberships.length };
      },
    },

    contentReport: {
      async findUnique({ where } = {}) {
        const key = where?.reporterId_targetType_targetId;
        if (!key) fail("contentReport.findUnique espera la clave compuesta");
        return (
          reports.find(
            (row) =>
              row.reporterId === key.reporterId &&
              row.targetType === key.targetType &&
              row.targetId === key.targetId,
          ) ?? null
        );
      },
      async findMany({ where } = {}) {
        return reports.filter((row) => matchWhere(row, where));
      },
      async count({ where } = {}) {
        return reports.filter((row) => matchWhere(row, where)).length;
      },
      async create({ data } = {}) {
        const row = {
          id: nextId("report"),
          status: "OPEN",
          details: "",
          createdAt: seed.now ?? new Date(),
          ...data,
        };
        reports.push(row);
        return row;
      },
    },

    userBlock: {
      async findUnique({ where } = {}) {
        const key = where?.blockerId_blockedId;
        if (!key) fail("userBlock.findUnique espera blockerId_blockedId");
        return (
          blocks.find((row) => row.blockerId === key.blockerId && row.blockedId === key.blockedId) ?? null
        );
      },
      async findMany({ where, include, orderBy } = {}) {
        const rows = sortRows(blocks.filter((row) => matchWhere(row, where)), orderBy);
        return rows.map((row) => (include?.blocked ? { ...row, blocked: authorOf(row.blockedId) } : row));
      },
      async create({ data } = {}) {
        const row = { id: nextId("block"), createdAt: seed.now ?? new Date(), ...data };
        blocks.push(row);
        return row;
      },
      async deleteMany({ where } = {}) {
        const before = blocks.length;
        for (let index = blocks.length - 1; index >= 0; index -= 1) {
          if (matchWhere(blocks[index], where)) blocks.splice(index, 1);
        }
        return { count: before - blocks.length };
      },
    },

    customer: {
      async findUnique({ where } = {}) {
        const row = customers.find((customer) => customer.id === where?.id) ?? null;
        return row ? { id: row.id, name: row.name, memberProfile: row.memberProfile ?? null } : null;
      },
    },

    communityNotification: {
      async findMany({ where, include, orderBy, take } = {}) {
        let rows = sortRows(notifications.filter((row) => matchWhere(row, where)), orderBy);
        if (take) rows = rows.slice(0, take);
        return rows.map((row) =>
          include?.actor ? { ...row, actor: row.actorId ? authorOf(row.actorId) : null } : row,
        );
      },
      async count({ where } = {}) {
        return notifications.filter((row) => matchWhere(row, where)).length;
      },
      async create({ data } = {}) {
        const row = {
          id: nextId("notification"),
          readAt: null,
          createdAt: seed.now ?? new Date(),
          ...data,
        };
        notifications.push(row);
        return row;
      },
      async updateMany({ where, data } = {}) {
        const rows = notifications.filter((row) => matchWhere(row, where));
        rows.forEach((row) => applyData(row, data));
        return { count: rows.length };
      },
    },

    /* Atajo de test: nombre visible ya resuelto para un id. */
    __profileOf: profileOf,
  };

  return db;
}
