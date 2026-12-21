import { useEffect, useRef, useState, type FormEvent } from "react";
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
import {
  loadMetaSdk,
  startMetaSignup,
} from "@/infrastructure/whatsapp/embeddedSignup";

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
  const signup = current?.signup;
  const [sdk, setSdk] = useState<Awaited<ReturnType<typeof loadMetaSdk>>>();
  const [sdkError, setSdkError] = useState("");
  const [sdkAttempt, setSdkAttempt] = useState(0);
  const [waitingForMeta, setWaitingForMeta] = useState(false);
  const signupRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!signup) return;
    let active = true;
    void loadMetaSdk(signup).then(
      (loaded) => {
        if (active) setSdk(loaded);
      },
      () => {
        if (active) setSdkError("No se pudo cargar la conexión con Meta.");
      },
    );
    return () => {
      active = false;
      signupRequest.current?.abort();
    };
  }, [signup, sdkAttempt]);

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
    if (!current?.connectedPhoneNumberId) return;
    setError("");
    setSaved(false);
    setSaving(true);
    try {
      await save({ botUserId: selected.id });
      setSaved(true);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "No se pudo guardar la configuración.",
      );
    } finally {
      setSaving(false);
    }
  };

  const connect = async () => {
    if (!signup || !sdk || signupRequest.current) return;
    const request = new AbortController();
    signupRequest.current = request;
    setError("");
    setSaved(false);
    setSaving(true);
    setWaitingForMeta(true);
    try {
      const authorization = await startMetaSignup(
        sdk,
        signup.configId,
        request.signal,
      );
      setWaitingForMeta(false);
      if (!authorization || request.signal.aborted) return;
      await save({
        botUserId: selected.id,
        signup: { organizationId, ...authorization },
      });
      setSaved(true);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "No se pudo conectar WhatsApp.",
      );
    } finally {
      signupRequest.current = null;
      setWaitingForMeta(false);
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
          La conexión con Meta aún no está configurada en VegyFresh.
        </Alert>
      )}
      {current?.available && (
        <Stack component="form" spacing={2} onSubmit={onSubmit}>
          {current.connectedPhoneNumberId &&
            !current.reauthorizationRequired && (
              <Typography variant="body2">
                {current.displayPhoneNumber
                  ? `WhatsApp conectado · ${current.displayPhoneNumber}`
                  : "WhatsApp conectado"}
              </Typography>
            )}
          {current.reauthorizationRequired && (
            <Alert severity="warning">
              Vuelve a conectar WhatsApp para habilitar las respuestas.
            </Alert>
          )}
          {sdkError && (
            <Alert
              severity="error"
              action={
                <Button
                  color="inherit"
                  size="small"
                  onClick={() => {
                    setSdkError("");
                    setSdkAttempt((attempt) => attempt + 1);
                  }}
                >
                  Reintentar
                </Button>
              }
            >
              {sdkError}
            </Alert>
          )}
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
          {error && <Alert severity="error">{error}</Alert>}
          {waitingForMeta && (
            <Alert
              severity="info"
              action={
                <Button color="inherit" size="small" onClick={() => signupRequest.current?.abort()}>
                  Cancelar
                </Button>
              }
            >
              Esperando respuesta de Meta. Si la ventana no aparece, revisa si tu navegador bloqueó la ventana emergente.
            </Alert>
          )}
          {saved && <Alert severity="success">Configuración guardada.</Alert>}
          {current.connectedPhoneNumberId && (
            <Button
              type="submit"
              variant="contained"
              disabled={saving}
              sx={{ alignSelf: "flex-start" }}
            >
              Guardar responsable
            </Button>
          )}
          {signup && (
            <Button
              type="button"
              variant={
                current.activationRequired || current.reauthorizationRequired
                  ? "contained"
                  : "outlined"
              }
              disabled={saving || !sdk}
              sx={{ alignSelf: "flex-start" }}
              onClick={() => void connect()}
            >
              {current.connectedPhoneNumberId
                ? "Volver a conectar WhatsApp"
                : "Conectar WhatsApp"}
            </Button>
          )}
        </Stack>
      )}
    </Paper>
  );
}
