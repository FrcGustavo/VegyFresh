import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import OrganizationPage from "./OrganizationPage";

const mocks = vi.hoisted(() => {
  const steps: string[] = [];
  return {
    steps,
    organization: null as { id: string; name: string } | null,
    savedOrganization: undefined as { id: string; name: string } | undefined,
    role: null as { name: string; permissions: string[] } | null,
    deleteCatalog: vi.fn(),
    navigate: vi.fn(() => { steps.push("navigate"); }),
    invalidate: vi.fn(async () => { steps.push("invalidate"); }),
    refreshSession: vi.fn(async () => { steps.push("refresh"); }),
  };
});

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...await importOriginal<typeof import("@tanstack/react-router")>(),
  useNavigate: () => mocks.navigate,
  useRouter: () => ({ invalidate: mocks.invalidate }),
}));
vi.mock("@/infrastructure/organization/useOrganizationEditor", () => ({
  useOrganizationEditor: () => ({
    detail: { data: mocks.savedOrganization, isLoading: false, error: null },
    deleteCatalog: {
      isPending: false,
      error: null,
      reset: vi.fn(),
      mutate: mocks.deleteCatalog,
    },
    ...Object.fromEntries(["create", "update"].map((action) => [action, {
      isPending: false,
      mutate: (_input: unknown, callbacks: { onSuccess?: (value: unknown) => unknown }) => {
        mocks.steps.push(action);
        void callbacks.onSuccess?.({ id: "org", name: "Nueva organización" });
      },
    }])),
  }),
}));
vi.mock("../../../auth/useAuth", () => ({
  useAuth: () => ({
    organization: mocks.organization,
    refreshSession: mocks.refreshSession,
    role: mocks.role,
  }),
}));

describe("OrganizationPage session changes", () => {
  beforeEach(() => {
    mocks.steps.length = 0;
    mocks.organization = null;
    mocks.savedOrganization = undefined;
    mocks.role = null;
    mocks.deleteCatalog.mockReset();
    mocks.navigate.mockClear();
    mocks.invalidate.mockReset().mockImplementation(async () => { mocks.steps.push("invalidate"); });
    mocks.refreshSession.mockReset().mockImplementation(async () => { mocks.steps.push("refresh"); });
  });

  it.each(["create", "update"])("refreshes route context before navigating after %s", async (action) => {
    if (action === "update") mocks.organization = { id: "org", name: "Org" };
    render(<OrganizationPage />);
    fireEvent.change(screen.getByRole("textbox", { name: "Nombre" }), { target: { value: "Nueva organización" } });
    fireEvent.click(screen.getByRole("button", { name: action === "create" ? "Guardar organización" : "Guardar cambios" }));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/orders" }));
    expect(mocks.steps).toEqual([action, "refresh", "invalidate", "navigate"]);
  });

  it.each(["refreshSession", "invalidate"] as const)("shows a %s failure without navigating", async (step) => {
    mocks[step].mockRejectedValueOnce(new Error("Sesión no disponible"));
    render(<OrganizationPage />);
    fireEvent.change(screen.getByRole("textbox", { name: "Nombre" }), { target: { value: "Nueva organización" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar organización" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Sesión no disponible");
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it("requires selected resources and the exact saved organization name", async () => {
    mocks.organization = mocks.savedOrganization = { id: "org", name: "Mi organización" };
    mocks.role = { name: "owner", permissions: ["*"] };
    render(<OrganizationPage />);
    await screen.findByDisplayValue("Mi organización");
    fireEvent.click(screen.getByRole("button", { name: "Eliminar catálogo" }));

    const confirm = screen.getByRole("button", { name: "Eliminar recursos" });
    const name = screen.getByRole("textbox", { name: "Nombre de la organización" });
    fireEvent.change(name, { target: { value: "Mi organización" } });
    expect(confirm).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: "Seleccionar todo" }));
    fireEvent.change(name, { target: { value: "mi organización" } });
    expect(confirm).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: "Clientes" }));
    fireEvent.change(name, { target: { value: "Mi organización" } });
    fireEvent.click(confirm);
    expect(mocks.deleteCatalog).toHaveBeenCalledWith({
      id: "org",
      input: {
        organizationName: "Mi organización",
        resources: ["suppliers", "products", "priceLists", "orders", "purchases"],
      },
    }, expect.any(Object));
  });
});
