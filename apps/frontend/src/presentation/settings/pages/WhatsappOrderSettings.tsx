import { useState, type FormEvent } from "react";
import {
  Alert,
  Autocomplete,
  Button,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useWhatsappOrderSettings } from "@/infrastructure/whatsapp/useWhatsappOrderSettings";

type Responsible = { id: string; name: string };

export function WhatsappOrderSettings({
  organizationId,
  user,
  canListUsers,
}: {
  organizationId: string;
  user: Responsible;
  canListUsers: boolean;
}) {
  const [search, setSearch] = useState("");
  const [selection, setSelection] = useState<Responsible | null>(null);
  const [verifyToken, setVerifyToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const { settings, users, save } = useWhatsappOrderSettings(
    organizationId,
    user.id,
    search,
    canListUsers,
  );
  const current = settings.data;
  const self = { id: user.id, name: `Asignarme a mí (${user.name})` };
  const assigned =
    current?.botUserId && current.botUserId !== user.id
      ? {
          id: current.botUserId,
          name: current.botUserName ?? "Usuario asignado",
        }
      : self;
  const selected = selection ?? assigned;
  const options = [self, selected, ...(users.data ?? [])];
  const availableOptions = options.filter(
    (option, index) =>
      options.findIndex(({ id }) => id === option.id) === index,
  );

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSaved(false);
    setSaving(true);
    try {
      await save({
        botUserId: selected.id,
        verifyToken: verifyToken || undefined,
      });
      setSaved(true);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "No se pudo guardar la configuración.",
      );
    } finally {
      setVerifyToken("");
      setSaving(false);
    }
  };

  return (
    <Paper sx={{ p: 2, maxWidth: 420, mt: 2 }}>
      <Typography variant="subtitle1" gutterBottom>
        WhatsApp
      </Typography>
      {settings.isPending && (
        <Typography variant="body2">Cargando configuración…</Typography>
      )}
      {settings.isError && (
        <Alert severity="error">{settings.error.message}</Alert>
      )}
      {current && !current.available && (
        <Alert severity="info">
          El número de WhatsApp del servidor no está disponible para esta
          organización.
        </Alert>
      )}
      {current?.available && (
        <Stack component="form" spacing={2} onSubmit={onSubmit}>
          <Autocomplete
            size="small"
            disableClearable
            disabled={saving}
            options={availableOptions}
            value={selected}
            getOptionLabel={(option) => option.name}
            getOptionKey={(option) => option.id}
            isOptionEqualToValue={(option, value) => option.id === value.id}
            filterOptions={(items) => items}
            loading={users.isFetching}
            onInputChange={(_, value, reason) =>
              setSearch(reason === "input" ? value : "")
            }
            onChange={(_, option) => {
              setSelection(option);
              setSaved(false);
            }}
            renderInput={(params) => (
              <TextField {...params} label="Responsable de pedidos" />
            )}
          />
          {users.isError && (
            <Alert severity="error">{users.error.message}</Alert>
          )}
          {current.activationRequired && (
            <TextField
              label="Token de verificación del webhook"
              helperText="Usa el mismo token que configuraste para verificar el webhook. Solo se requiere al vincular el número."
              type="password"
              autoComplete="off"
              size="small"
              required
              disabled={saving}
              value={verifyToken}
              onChange={(event) => setVerifyToken(event.target.value)}
            />
          )}
          {error && <Alert severity="error">{error}</Alert>}
          {saved && <Alert severity="success">Configuración guardada.</Alert>}
          <Button
            type="submit"
            variant="contained"
            disabled={saving}
            sx={{ alignSelf: "flex-start" }}
          >
            {current.activationRequired
              ? "Vincular WhatsApp"
              : "Guardar responsable"}
          </Button>
        </Stack>
      )}
    </Paper>
  );
}
