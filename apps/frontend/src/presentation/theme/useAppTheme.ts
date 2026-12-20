import { useMediaQuery } from "@mui/material";
import { createTheme, type PaletteMode } from "@mui/material/styles";
import { useMemo } from "react";
import { useThemePreferenceStore } from "@/infrastructure/preferences/useThemePreferenceStore";
export const brandScale = {
    20: "#f9fbf7",
    50: "#eff8f2",
    100: "#d8eee1",
    200: "#b5dfca",
    300: "#93e2c8",
    400: "#52b796",
    500: "#279475",
    600: "#087f67",
    700: "#12664f",
    800: "#124e3a",
    900: "#143a2c",
    1000: "#09251b",
} as const;
// Tonal elevation separates working surfaces without relying on black shadows.
export const darkRoles = {
    canvas: "#202e2b",
    navigation: "#263733",
    container: "#2b3c37",
    high: "#344942",
    outline: "#8da99c",
    divider: "#4c645a",
    onSurface: "#edf5ef",
    onSurfaceVariant: "#c3d5ca",
} as const;
declare module "@mui/material/styles" {
    interface PaletteColor {
        20?: string;
        1000?: string;
    }
    interface SimplePaletteColorOptions {
        20?: string;
        1000?: string;
    }
}
export const createAppTheme = (mode: PaletteMode) => {
    const dark = mode === "dark";
    return createTheme({
        spacing: 8,
        palette: {
            mode,
            primary: { ...brandScale,
                main: dark ? brandScale[300] : brandScale[700],
                light: dark ? brandScale[200] : brandScale[600],
                dark: dark ? brandScale[400] : brandScale[900],
                contrastText: dark ? brandScale[1000] : "#ffffff" },
            secondary: { main: dark ? "#d7dca5" : "#586330",
                contrastText: dark ? "#252d09" : "#ffffff" },
            success: { main: dark ? brandScale[300] : brandScale[700] },
            warning: { main: dark ? "#ffca80" : "#875000" },
            error: { main: dark ? "#ffb4ab" : "#ba1a1a" },
            info: { main: dark ? "#a1caff" : "#235f98" },
            background: { default: dark ? darkRoles.canvas : brandScale[20],
                paper: dark ? darkRoles.container : "#ffffff" },
            text: { primary: dark ? darkRoles.onSurface : brandScale[900],
                secondary: dark ? darkRoles.onSurfaceVariant : "#3f6254" },
            divider: dark ? darkRoles.divider : "#d8e7dc",
            action: { ...(dark && { active: darkRoles.onSurfaceVariant }), hover: dark ? "rgba(147,226,200,.08)" : "rgba(18,102,79,.04)",
                selected: dark ? "rgba(147,226,200,.14)" : "rgba(18,102,79,.10)" },
        },
        typography: {
            fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
            fontSize: 14,
            htmlFontSize: 16,
            h1: { fontSize: "2.8125rem",
                lineHeight: 1.15,
                fontWeight: 500,
                letterSpacing: "-.025em" },
            h2: { fontSize: "2.25rem",
                lineHeight: 1.22,
                fontWeight: 500,
                letterSpacing: "-.02em" },
            h3: { fontSize: "2rem",
                lineHeight: 1.25,
                fontWeight: 500 },
            h4: { fontSize: "1.75rem",
                lineHeight: 1.3,
                fontWeight: 500 },
            h5: { fontSize: "1.5rem",
                lineHeight: 1.33,
                fontWeight: 500 },
            h6: { fontSize: "1.25rem",
                lineHeight: 1.4,
                fontWeight: 600 },
            body1: { fontSize: "1rem",
                lineHeight: 1.5 },
            body2: { fontSize: ".875rem",
                lineHeight: 1.5 },
            button: { fontWeight: 600,
                textTransform: "none",
                letterSpacing: ".01em" },
        },
        shape: { borderRadius: 16 },
        components: {
            MuiCssBaseline: { styleOverrides: { html: { fontSize: "100%" },
                    body: { fontSize: "1rem" },
                    "*:focus-visible": { outline: `3px solid ${dark ? brandScale[300] : brandScale[600]}`,
                        outlineOffset: 3 } } },
            MuiPaper: { defaultProps: { elevation: 0 },
                styleOverrides: { root: { backgroundImage: "none" } } },
            MuiCard: { styleOverrides: { root: ({ theme }) => ({ border: `1px solid ${theme.palette.divider}`,
                        borderRadius: 16,
                        boxShadow: dark ? "none" : "0 2px 8px rgba(20,58,44,.04)" }) } },
            MuiOutlinedInput: { styleOverrides: { root: {
                borderRadius: 12,
                ...(dark && {
                    "&:not(.Mui-error):not(.Mui-disabled):not(.Mui-focused) .MuiOutlinedInput-notchedOutline": { borderColor: darkRoles.outline },
                    "&:hover:not(.Mui-error):not(.Mui-disabled):not(.Mui-focused) .MuiOutlinedInput-notchedOutline": { borderColor: darkRoles.onSurfaceVariant },
                }),
            } } },
            MuiDrawer: { styleOverrides: { paper: dark ? { backgroundColor: darkRoles.navigation } : {} } },
            MuiMenu: { styleOverrides: { paper: dark ? { backgroundColor: darkRoles.high } : {} } },
            MuiPopover: { styleOverrides: { paper: dark ? { backgroundColor: darkRoles.high } : {} } },
            MuiIconButton: { styleOverrides: { root: { minWidth: 40, minHeight: 40 } } },
            MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: {
                root: { borderRadius: 100, minHeight: 40, paddingInline: 24 },
                sizeSmall: { minHeight: 36, paddingInline: 16 },
                outlined: ({ ownerState }) => dark && ownerState.color === "primary" ? { "&:not(.Mui-disabled)": { borderColor: darkRoles.outline } } : {},
            } },
            MuiChip: { styleOverrides: { root: { borderRadius: 8 } } },
            MuiDialog: { styleOverrides: { paper: { borderRadius: 28, ...(dark && { backgroundColor: darkRoles.high }) } } },
            MuiListItemButton: { styleOverrides: { root: { borderRadius: 100,
                        marginBlock: 4,
                        minHeight: 48 } } },
            MuiAppBar: { defaultProps: { elevation: 0 },
                styleOverrides: { root: ({ theme }) => ({ backgroundColor: dark ? darkRoles.high : brandScale[50], color: theme.palette.text.primary, borderBottom: `1px solid ${theme.palette.divider}` }) } },
            MuiTableCell: { styleOverrides: { root: { padding: "16px", ...(dark && { borderColor: darkRoles.divider }) },
                    head: ({ theme }) => ({ backgroundColor: dark ? darkRoles.high : brandScale[50],
                        color: theme.palette.text.primary,
                        fontWeight: 600 }) } },
        },
    });
};
export const useAppTheme = () => {
    const prefersDarkMode = useMediaQuery("(prefers-color-scheme: dark)");
    const themePreference = useThemePreferenceStore((state) => state.themePreference);
    const setThemePreference = useThemePreferenceStore((state) => state.setThemePreference);
    const resolvedMode = useMemo<PaletteMode>(() => {
        if (themePreference === "system") {
            return prefersDarkMode ? "dark" : "light";
        }
        return themePreference;
    }, [prefersDarkMode,
        themePreference]);
    const theme = useMemo(() => createAppTheme(resolvedMode), [resolvedMode]);
    return { theme,
        themePreference,
        setThemePreference };
};
