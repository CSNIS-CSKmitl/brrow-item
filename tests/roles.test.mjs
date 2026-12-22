import test from "node:test";
import assert from "node:assert/strict";
import {
  isBorrowlyAdmin,
  canBypassTeacherApproval,
  hasInvalidRoleConfiguration,
} from "../src/lib/roles.js";
import {
  isAdminOrSuperadmin,
  syncMissingStaffNames,
  formatStaffName,
} from "../src/lib/server/iam-staff-sync.js";

test("isBorrowlyAdmin identifies authorized roles", () => {
  assert.equal(isBorrowlyAdmin({ email: "log@cskmitl.com" }), false);
  assert.equal(
    isBorrowlyAdmin({ expand: { user_type: { type: "admin" } } }),
    false,
  );
  assert.equal(
    isBorrowlyAdmin({ expand: { user_type: { id: "000000000000000" } } }),
    false,
  );
  assert.equal(
    isBorrowlyAdmin({ expand: { user_type: { type: "superadmin" } } }),
    true,
  );
  assert.equal(
    isBorrowlyAdmin({ expand: { user_type: { type: "super_admin" } } }),
    true,
  );
  assert.equal(
    isBorrowlyAdmin({ expand: { user_type: { id: "000000000000005" } } }),
    false,
  );
  assert.equal(
    isBorrowlyAdmin({
      expand: {
        user_type: [
          { id: "000000000000005", type: "head" },
          { id: "000000000000002", type: "teachers" },
        ],
      },
    }),
    true,
  );
  assert.equal(
    isBorrowlyAdmin({ expand: { user_type: { type: "student" } } }),
    false,
  );
  assert.equal(isBorrowlyAdmin(null), false);
});

test("canBypassTeacherApproval requires teacher/staff/head/super_admin and rejects admin-only or admin+student", () => {
  assert.equal(
    canBypassTeacherApproval({
      user_type: ["000000000000000"],
      expand: { user_type: [{ id: "000000000000000", type: "admin" }] },
    }),
    false,
  );
  assert.equal(
    canBypassTeacherApproval({
      user_type: ["000000000000000", "000000000000001"],
      expand: {
        user_type: [
          { id: "000000000000000", type: "admin" },
          { id: "000000000000001", type: "students" },
        ],
      },
    }),
    false,
  );
  assert.equal(
    canBypassTeacherApproval({
      expand: { user_type: [{ id: "000000000000001", type: "students" }] },
    }),
    false,
  );
  assert.equal(
    canBypassTeacherApproval({
      expand: {
        user_type: [
          { id: "000000000000000", type: "admin" },
          { id: "000000000000002", type: "teachers" },
        ],
      },
    }),
    true,
  );
  assert.equal(
    canBypassTeacherApproval({
      expand: { user_type: [{ id: "000000000000004", type: "staff" }] },
    }),
    true,
  );
  assert.equal(
    canBypassTeacherApproval({
      expand: { user_type: [{ id: "000000000000005", type: "head" }] },
    }),
    false,
  );
  assert.equal(
    canBypassTeacherApproval({
      expand: {
        user_type: [
          { id: "000000000000005", type: "head" },
          { id: "000000000000002", type: "teachers" },
        ],
      },
    }),
    true,
  );
  assert.equal(
    canBypassTeacherApproval({
      expand: { user_type: [{ id: "000000000000009", type: "super_admin" }] },
    }),
    true,
  );
  assert.equal(canBypassTeacherApproval({ email: "log@cskmitl.com" }), false);
  assert.equal(canBypassTeacherApproval(null), false);
});

test("hasInvalidRoleConfiguration rejects standalone admin/head/csnis_member/reporter/head_csnis without base role", () => {
  // Forbidden standalone roles (by expanded type and by raw ID)
  for (const [id, type] of [
    ["000000000000000", "admin"],
    ["000000000000005", "head"],
    ["000000000000010", "reporter"],
    ["000000000000011", "csnis_member"],
    ["000000000000012", "head_csnis"],
  ]) {
    assert.equal(
      hasInvalidRoleConfiguration({
        user_type: [id],
        expand: { user_type: [{ id, type }] },
      }),
      true,
      `expected standalone ${type} to be invalid`,
    );
    assert.equal(
      hasInvalidRoleConfiguration({ user_type: [id] }),
      true,
      `expected raw standalone ${id} (${type}) to be invalid`,
    );
  }

  // Multiple non-standalone roles combined with no base role -> still invalid
  assert.equal(
    hasInvalidRoleConfiguration({
      user_type: ["000000000000000", "000000000000012"],
      expand: {
        user_type: [
          { id: "000000000000000", type: "admin" },
          { id: "000000000000012", type: "head_csnis" },
        ],
      },
    }),
    true,
  );

  // Valid when paired with a base role (students, teachers, staff, guests, super_admin)
  assert.equal(
    hasInvalidRoleConfiguration({
      user_type: ["000000000000000", "000000000000001"],
      expand: {
        user_type: [
          { id: "000000000000000", type: "admin" },
          { id: "000000000000001", type: "students" },
        ],
      },
    }),
    false,
  );
  assert.equal(
    hasInvalidRoleConfiguration({
      user_type: ["000000000000005", "000000000000002"],
    }),
    false,
  );
  assert.equal(
    hasInvalidRoleConfiguration({
      user_type: ["000000000000011", "000000000000001"],
    }),
    false,
  );
  assert.equal(
    hasInvalidRoleConfiguration({
      user_type: ["000000000000010", "000000000000004"],
    }),
    false,
  );
  assert.equal(
    hasInvalidRoleConfiguration({
      user_type: ["000000000000009"],
      expand: { user_type: [{ id: "000000000000009", type: "super_admin" }] },
    }),
    false,
  );
  assert.equal(
    hasInvalidRoleConfiguration({ user_type: ["000000000000001"] }),
    false,
  );
  assert.equal(
    hasInvalidRoleConfiguration({ email: "log@cskmitl.com", user_type: ["000000000000000"] }),
    true,
  );
  assert.equal(hasInvalidRoleConfiguration(null), false);
});

test("isAdminOrSuperadmin recognizes PocketBase user_type.type and raw IDs", () => {
  assert.equal(
    isAdminOrSuperadmin({
      user_type: ["000000000000000"],
      expand: { user_type: [{ id: "000000000000000", type: "admin" }] },
    }),
    true,
  );
  assert.equal(
    isAdminOrSuperadmin({
      user_type: ["000000000000000", "000000000000001"],
      expand: {
        user_type: [
          { id: "000000000000000", type: "admin" },
          { id: "000000000000001", type: "students" },
        ],
      },
    }),
    true,
  );
  assert.equal(
    isAdminOrSuperadmin({
      user_type: ["000000000000009"],
      expand: { user_type: [{ id: "000000000000009", type: "super_admin" }] },
    }),
    true,
  );
  assert.equal(
    isAdminOrSuperadmin({ user_type: ["000000000000000"] }),
    true,
  );
  assert.equal(
    isAdminOrSuperadmin({ user_type: ["000000000000009"] }),
    true,
  );
  assert.equal(
    isAdminOrSuperadmin({
      user_type: ["000000000000001"],
      expand: { user_type: [{ id: "000000000000001", type: "students" }] },
    }),
    false,
  );
  assert.equal(
    isAdminOrSuperadmin({
      user_type: ["000000000000002"],
      expand: { user_type: [{ id: "000000000000002", type: "teachers" }] },
    }),
    false,
  );
});

test("syncMissingStaffNames parses nested data.data, updates empty names, and creates missing active CS users", async () => {
  const updated = [];
  const created = [];
  const mockPb = {
    collection(name) {
      assert.equal(name, "users");
      return {
        async getFullList() {
          return [
            { id: "u1", email: "existing-empty@kmitl.ac.th", name: "" },
            { id: "u2", email: "existing-named@kmitl.ac.th", name: "Already Named" },
          ];
        },
        async update(id, data) {
          updated.push({ id, data });
          return { id, ...data };
        },
        async create(data) {
          created.push(data);
          return { id: `new_${created.length}`, ...data };
        },
      };
    },
  };

  const mockFetch = async () => ({
    ok: true,
    async json() {
      return {
        status: 200,
        message: "OK",
        data: {
          data: [
            // Existing user with empty name (non-CS dept) -> should still update name
            {
              email: "existing-empty@kmitl.ac.th",
              status: "Y",
              title: "นาย",
              special_title: "ดร.",
              academic_position: "ผศ.",
              firstname_th: "สมชาย",
              lastname_th: "ใจดี",
              profiles: [{ role: "teacher", department: { id: "lock-05-04" } }],
            },
            // Existing user with name already set -> skip
            {
              email: "existing-named@kmitl.ac.th",
              status: "Y",
              title: "นางสาว",
              firstname_th: "สมหญิง",
              lastname_th: "รักเรียน",
              profiles: [{ role: "teacher", department: { id: "lock-05-06" } }],
            },
            // Missing active CS teacher -> create as teachers (000000000000002)
            {
              email: "cs-teacher@kmitl.ac.th",
              status: "Y",
              title: "นาย",
              special_title: "ดร.",
              academic_position: "รศ.",
              firstname_th: "วิทยา",
              lastname_th: "คอมพิวเตอร์",
              profiles: [{ role: "teacher", department: { id: "lock-05-06" } }],
            },
            // Missing active CS support staff -> create as staff (000000000000004)
            {
              email: "cs-staff@kmitl.ac.th",
              status: "Y",
              title: "นางสาว",
              special_title: null,
              academic_position: "",
              firstname_th: "สุดา",
              lastname_th: "สนับสนุน",
              profiles: [{ role: "staff", department: { id: "35" } }],
            },
            // Missing retired CS teacher (status RT) -> skip creation
            {
              email: "retired-cs@kmitl.ac.th",
              status: "RT",
              title: "นาย",
              firstname_th: "เกษียณ",
              lastname_th: "แล้ว",
              profiles: [{ role: "teacher", department: { id: "lock-05-06" } }],
            },
            // Missing active Physics teacher -> skip creation
            {
              email: "physics-teacher@kmitl.ac.th",
              status: "Y",
              title: "นาย",
              firstname_th: "ฟิสิกส์",
              lastname_th: "วิทยา",
              profiles: [{ role: "teacher", department: { id: "lock-05-04" } }],
            },
          ],
          meta: { total: 6, page: 1, limit: 0, totalPage: 1 },
        },
      };
    },
  });

  await syncMissingStaffNames(async () => mockPb, {
    force: true,
    fetchFn: mockFetch,
    apiKeyOverride: "test-key",
  });

  assert.deepEqual(updated, [
    { id: "u1", data: { name: "ผศ.ดร.สมชาย ใจดี" } },
  ]);
  assert.equal(created.length, 2);
  assert.equal(created[0].email, "cs-teacher@kmitl.ac.th");
  assert.equal(created[0].name, "รศ.ดร.วิทยา คอมพิวเตอร์");
  assert.deepEqual(created[0].user_type, ["000000000000002"]);
  assert.equal(created[0].verified, true);
  assert.equal(created[0].emailVisibility, true);
  assert.equal(created[1].email, "cs-staff@kmitl.ac.th");
  assert.equal(created[1].name, "นางสาวสุดา สนับสนุน");
  assert.deepEqual(created[1].user_type, ["000000000000004"]);

  assert.equal(
    formatStaffName({
      title: "ว่าที่ร้อยตรี",
      special_title: "ว่าที่ร้อยตรี ดร.",
      academic_position: "อ.",
      firstname_th: "ทดสอบ",
      lastname_th: "ระบบ",
    }),
    "อ.ว่าที่ร้อยตรี ดร.ทดสอบ ระบบ",
  );
});
