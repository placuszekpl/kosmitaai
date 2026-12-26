package pl.kosmita.crosshair;

import java.awt.FileDialog;
import java.awt.Frame;
import java.io.File;
import java.nio.file.Path;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

public final class CrosshairScreen extends Screen {
    private String status = "Wybierz PNG albo otwórz edytor.";
    private final int panelWidth = 300;

    public CrosshairScreen() {
        super(Component.literal("Crosshair Creator"));
    }

    @Override
    protected void init() {
        int left = (width - panelWidth) / 2;
        int y = height / 2 - 62;

        addRenderableWidget(Button.builder(Component.literal("Wgraj obraz PNG"), button -> importImage())
            .bounds(left + 10, y, panelWidth - 20, 22).build());
        addRenderableWidget(Button.builder(Component.literal("Stwórz własny celownik"), button ->
            Minecraft.getInstance().gui.setScreen(new CrosshairEditorScreen(this)))
            .bounds(left + 10, y + 27, panelWidth - 20, 22).build());

        addRenderableWidget(Button.builder(Component.literal("Preset: Krzyżyk"), button -> {
            CrosshairData.usePreset("plus"); status = "Wybrano krzyżyk.";
        }).bounds(left + 10, y + 54, 90, 20).build());
        addRenderableWidget(Button.builder(Component.literal("Kropka"), button -> {
            CrosshairData.usePreset("dot"); status = "Wybrano kropkę.";
        }).bounds(left + 105, y + 54, 85, 20).build());
        addRenderableWidget(Button.builder(Component.literal("X"), button -> {
            CrosshairData.usePreset("x"); status = "Wybrano X.";
        }).bounds(left + 195, y + 54, 95, 20).build());

        addRenderableWidget(Button.builder(Component.literal("Rozmiar −"), button -> CrosshairData.changeScale(-1))
            .bounds(left + 10, y + 80, 135, 20).build());
        addRenderableWidget(Button.builder(Component.literal("Rozmiar +"), button -> CrosshairData.changeScale(1))
            .bounds(left + 155, y + 80, 135, 20).build());
        addRenderableWidget(Button.builder(Component.literal(CrosshairData.isEnabled() ? "Celownik: ON" : "Celownik: OFF"),
            button -> {
                CrosshairData.toggleEnabled();
                button.setMessage(Component.literal(CrosshairData.isEnabled() ? "Celownik: ON" : "Celownik: OFF"));
            }).bounds(left + 10, y + 106, 135, 20).build());
        addRenderableWidget(Button.builder(Component.literal("Przywróć domyślny"), button -> {
            CrosshairData.reset(); status = "Przywrócono domyślny celownik.";
        }).bounds(left + 155, y + 106, 135, 20).build());
        addRenderableWidget(Button.builder(Component.literal("Zamknij"), button -> onClose())
            .bounds(left + 10, y + 133, panelWidth - 20, 20).build());
    }

    private void importImage() {
        FileDialog dialog = new FileDialog((Frame) null, "Wybierz celownik PNG", FileDialog.LOAD);
        dialog.setFile("*.png");
        dialog.setVisible(true);
        String directory = dialog.getDirectory();
        String filename = dialog.getFile();
        dialog.dispose();
        if (directory == null || filename == null) {
            status = "Nie wybrano pliku.";
            return;
        }
        Path path = Path.of(directory, filename);
        if (!filename.toLowerCase().endsWith(".png")) {
            status = "Wybierz plik PNG.";
        } else {
            status = CrosshairData.importPng(path) ? "Wgrano celownik PNG!" : "Nie udało się odczytać PNG.";
        }
    }

    @Override
    public void extractRenderState(GuiGraphicsExtractor graphics, int mouseX, int mouseY, float delta) {
        int left = (width - panelWidth) / 2;
        int top = height / 2 - 100;
        graphics.fill(left, top, left + panelWidth, top + 190, 0xF0191723);
        graphics.fill(left, top, left + panelWidth, top + 3, 0xFF8957E5);
        graphics.centeredText(font, Component.literal("CROSSHAIR CREATOR"), width / 2, top + 12, 0xFFC5A5FF);
        graphics.centeredText(font, Component.literal("Podgląd celownika"), width / 2, top + 30, 0xFFFFFFFF);
        CrosshairData.drawPreview(graphics, width / 2, top + 65);
        graphics.centeredText(font, Component.literal(status), width / 2, top + 91, 0xFFBDB5C9);
        graphics.centeredText(font, Component.literal("Rozmiar: " + CrosshairData.scale()), width / 2, top + 108, 0xFFC5A5FF);
        super.extractRenderState(graphics, mouseX, mouseY, delta);
    }

    @Override
    public boolean isPauseScreen() { return false; }
}
