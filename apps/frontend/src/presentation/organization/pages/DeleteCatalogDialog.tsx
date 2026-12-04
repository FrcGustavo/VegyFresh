import { useId, useState, type FormEvent } from "react";
import type { DeleteCatalogInput } from "@vegyfresh/api-client";
import {
  Alert,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  FormGroup,
  TextField,
} from "@mui/material";

const RESOURCES = {
  clients: "Clientes",
  suppliers: "Proveedores",
  products: "Productos",
  priceLists: "Listas de precios",
  orders: "Pedidos",
  purchases: "Compras",
} satisfies Record<DeleteCatalogInput["resources"][number], string>;

type Resource = keyof typeof RESOURCES;
const resourceKeys = Object.keys(RESOURCES) as Resource[];

interface DeleteCatalogDialogProps {
  organizationName: string;
  isPending: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: (input: DeleteCatalogInput) => void;
}

export function DeleteCatalogDialog({
  organizationName,
  isPending,
  error,
  onClose,
  onConfirm,
}: DeleteCatalogDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const [selected, setSelected] = useState<Resource[]>([]);
  const [confirmation, setConfirmation] = useState("");
  const allSelected = selected.length === resourceKeys.length;
  const canConfirm =
    selected.length > 0 && confirmation === organizationName && !isPending;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (canConfirm) {
      onConfirm({ resources: selected, organizationName: confirmation });
    }
  };

  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      onClose={isPending ? undefined : onClose}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
    >
      <form onSubmit={submit}>
        <DialogTitle id={titleId}>Eliminar catálogo</DialogTitle>
        <DialogContent>
          <DialogContentText id={descriptionId}>
            Selecciona los recursos que quieres eliminar de forma permanente.
          </DialogContentText>
          <FormGroup sx={{ my: 1 }}>
            <FormControlLabel
              label="Seleccionar todo"
              control={
                <Checkbox
                  checked={allSelected}
                  indeterminate={selected.length > 0 && !allSelected}
                  disabled={isPending}
                  onChange={(_, checked) =>
                    setSelected(checked ? resourceKeys : [])
                  }
                />
              }
            />
            {resourceKeys.map((resource) => (
              <FormControlLabel
                key={resource}
                label={RESOURCES[resource]}
                sx={{ ml: 2 }}
                control={
                  <Checkbox
                    checked={selected.includes(resource)}
                    disabled={isPending}
                    onChange={(_, checked) =>
                      setSelected((current) =>
                        checked
                          ? [...current, resource]
                          : current.filter((item) => item !== resource),
                      )
                    }
                  />
                }
              />
            ))}
          </FormGroup>
          {selected.includes("clients") && (
            <DialogContentText>
              Los clientes eliminados perderán su acceso al portal.
            </DialogContentText>
          )}
          {selected.includes("products") && (
            <DialogContentText>
              Se eliminarán también los precios y movimientos de inventario de
              los productos.
            </DialogContentText>
          )}
          {selected.includes("priceLists") && (
            <DialogContentText>
              Se eliminarán también los precios y las asignaciones a clientes de
              esas listas.
            </DialogContentText>
          )}
          {selected.includes("purchases") && !selected.includes("products") && (
            <DialogContentText>
              Al eliminar las compras se descontarán del inventario las
              cantidades compradas.
            </DialogContentText>
          )}
          <TextField
            fullWidth
            label="Nombre de la organización"
            helperText={
              <>
                Escribe exactamente <strong>{organizationName}</strong> para
                confirmar.
              </>
            }
            value={confirmation}
            disabled={isPending}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="off"
            sx={{ mt: 2 }}
          />
          {error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={isPending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="contained"
            color="error"
            disabled={!canConfirm}
          >
            {isPending ? "Eliminando…" : "Eliminar recursos"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
