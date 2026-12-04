import { useEffect, useState, type FormEvent } from "react";
import BusinessRoundedIcon from "@mui/icons-material/BusinessRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Typography,
} from "@mui/material";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useOrganizationEditor } from "@/infrastructure/organization/useOrganizationEditor";
import { canAccessOrganizationResource } from "@/domain/auth/authorization";
import { useAuth } from "../../../auth/useAuth";
import {
  OrganizationForm,
  type OrganizationFormData,
  type OrganizationFormSection,
} from "../../organizations/components/OrganizationForm";
import {
  EMPTY_ORGANIZATION_FORM,
  organizationToFormData,
} from "../../organizations/components/OrganizationForm.utils";
import { DeleteCatalogDialog } from "./DeleteCatalogDialog";

const ORGANIZATION_MENU: Array<{
  key: OrganizationFormSection;
  label: string;
  icon: typeof BusinessRoundedIcon;
}> = [
  { key: "general", label: "General", icon: BusinessRoundedIcon },
  { key: "folios", label: "Folios", icon: ReceiptLongRoundedIcon },
];

export default function OrganizationPage() {
  const navigate = useNavigate();
  const router = useRouter();
  const { organization, refreshSession, role } = useAuth();
  const organizationId = organization?.id ?? "";

  const [activeSection, setActiveSection] =
    useState<OrganizationFormSection>("general");
  const [formData, setFormData] = useState<OrganizationFormData>(
    EMPTY_ORGANIZATION_FORM,
  );
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [deleteCatalogFor, setDeleteCatalogFor] = useState<string | null>(null);
  const {
    detail: organizationQuery,
    create: createMutation,
    update: updateMutation,
    deleteCatalog,
  } = useOrganizationEditor(organizationId);

  useEffect(() => {
    if (organizationQuery.data) {
      queueMicrotask(() => {
        setFormData(organizationToFormData(organizationQuery.data));
      });
    }
  }, [organizationQuery.data]);

  const displayedError = error || organizationQuery.error?.message || "";
  const savedOrganization = organizationQuery.data;
  const canDeleteCatalog =
    savedOrganization?.id === organizationId &&
    canAccessOrganizationResource(role);

  const handleChange = (name: keyof OrganizationFormData, value: string) => {
    setFormData((current) => ({
      ...current,
      [name]: name === "name" ? value : value.trim() ? value.trim() : null,
    }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    const payload = {
      name: formData.name.trim(),
      logo_url: formData.logo_url,
      legal_name: formData.legal_name,
      email: formData.email,
      phone_number: formData.phone_number,
      address: formData.address,
      product_folio_prefix: formData.product_folio_prefix,
      price_list_folio_prefix: formData.price_list_folio_prefix,
      order_folio_prefix: formData.order_folio_prefix,
      client_folio_prefix: formData.client_folio_prefix,
      supplier_folio_prefix: formData.supplier_folio_prefix,
      user_folio_prefix: formData.user_folio_prefix,
      purchase_folio_prefix: formData.purchase_folio_prefix,
    };

    if (!organizationId) {
      createMutation.mutate(payload, {
        onSuccess: async () => {
          try {
            await refreshSession();
            await router.invalidate();
            void navigate({ to: "/orders" });
          } catch (refreshError) {
            setError(
              refreshError instanceof Error
                ? refreshError.message
                : "No se pudo actualizar la sesión",
            );
          }
        },
        onError: (createError) => setError(createError.message),
      });
      return;
    }

    updateMutation.mutate(
      { id: organizationId, input: payload },
      {
        onSuccess: async (updated) => {
          try {
            setFormData(organizationToFormData(updated));
            await refreshSession();
            await router.invalidate();
            setSuccess("Organización actualizada");
            void navigate({ to: "/orders" });
          } catch (refreshError) {
            setError(
              refreshError instanceof Error
                ? refreshError.message
                : "No se pudo actualizar la sesión",
            );
          }
        },
        onError: (saveError) => setError(saveError.message),
      },
    );
  };

  if (organizationQuery.isLoading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", mt: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 2 }}>
      <Typography variant="h5" gutterBottom>
        {organizationId ? "Organización" : "Configurar organización"}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {organizationId
          ? "Edita los datos visibles de tu organización y los prefijos de folio."
          : "Completa los datos para activar tu cuenta."}
      </Typography>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "220px minmax(0, 960px)" },
          gap: 2,
          alignItems: "start",
        }}
      >
        <Paper sx={{ overflow: "hidden" }}>
          <List component="nav" aria-label="Opciones de organización">
            {ORGANIZATION_MENU.map((item) => {
              const Icon = item.icon;
              return (
                <ListItemButton
                  key={item.key}
                  selected={activeSection === item.key}
                  onClick={() => setActiveSection(item.key)}
                >
                  <ListItemIcon>
                    <Icon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText primary={item.label} />
                </ListItemButton>
              );
            })}
          </List>
          {canDeleteCatalog && (
            <Box sx={{ p: 1 }}>
              <Button
                fullWidth
                color="error"
                startIcon={<DeleteOutlineRoundedIcon />}
                onClick={() => {
                  deleteCatalog.reset();
                  setDeleteCatalogFor(organizationId);
                  setSuccess("");
                }}
              >
                Eliminar catálogo
              </Button>
            </Box>
          )}
        </Paper>

        <Paper sx={{ p: 3 }}>
          {displayedError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {displayedError}
            </Alert>
          )}
          {success && (
            <Alert severity="success" sx={{ mb: 2 }}>
              {success}
            </Alert>
          )}

          <OrganizationForm
            value={formData}
            onChange={handleChange}
            onSubmit={handleSubmit}
            section={activeSection}
            isSubmitting={createMutation.isPending || updateMutation.isPending}
            submitLabel={
              organizationId ? "Guardar cambios" : "Guardar organización"
            }
            secondaryActionLabel={organizationId ? "Volver" : undefined}
            onSecondaryAction={
              organizationId ? () => void navigate({ to: "/settings" }) : undefined
            }
          />
        </Paper>
      </Box>
      {canDeleteCatalog &&
        savedOrganization &&
        deleteCatalogFor === organizationId && (
          <DeleteCatalogDialog
            key={organizationId}
            organizationName={savedOrganization.name}
            isPending={deleteCatalog.isPending}
            error={deleteCatalog.error?.message}
            onClose={() => setDeleteCatalogFor(null)}
            onConfirm={(input) =>
              deleteCatalog.mutate(
                { id: organizationId, input },
                {
                  onSuccess: () => {
                    setDeleteCatalogFor(null);
                    setSuccess("Se eliminaron los recursos seleccionados.");
                  },
                },
              )
            }
          />
        )}
    </Box>
  );
}
