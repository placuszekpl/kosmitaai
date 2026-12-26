package pl.kosmita.crosshair;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

public final class CrosshairEditorScreen extends Screen {
    private static final int GRID = 15;
    private static final int CELL = 16;
    private final Screen parent;

    public CrosshairEditorScreen(Screen parent) {
        super(Component.literal("Edytor celownika"));
        this.parent = parent;
    }

    @Override
    protected void init() {
        int gridLeft = (width - GRID * CELL) / 2;
        int gridTop = (height - GRID * CELL) / 2 - 24;
        for (int y = 0; y < GRID; y++) {
            for (int x = 0; x < GRID; x++) {
                final int px = x;
                final int py = y;
                boolean active = CrosshairData.pixelOn(x, y);
                Button cell = Button.builder(Component.literal(active ? "■" : "·"), button -> {
                    boolean next = !CrosshairData.pixelOn(px, py);
                    CrosshairData.setPixel(px, py, next);
                    button.setMessage(Component.literal(next ? "■" : "·"));
                }).bounds(gridLeft + x * CELL, gridTop + y * CELL, CELL - 1, CELL - 1).build();
                addRenderableWidget(cell);
            }
        }

        int buttonY = gridTop + GRID * CELL + 12;
        addRenderableWidget(Button.builder(Component.literal("Wyczyść"), button -> {
            for (int y = 0; y < GRID; y++)
                for (int x = 0; x < GRID; x++) CrosshairData.setPixel(x, y, false);
            Minecraft.getInstance().gui.setScreen(new CrosshairEditorScreen(parent));
        }).bounds(width / 2 - 105, buttonY, 100, 20).build());
        addRenderableWidget(Button.builder(Component.literal("Gotowe"), button ->
            Minecraft.getInstance().gui.setScreen(parent))
            .bounds(width / 2 + 5, buttonY, 100, 20).build());
    }

    @Override
    public void extractRenderState(GuiGraphicsExtractor graphics, int mouseX, int mouseY, float delta) {
        int gridLeft = (width - GRID * CELL) / 2;
        int gridTop = (height - GRID * CELL) / 2 - 24;
        graphics.fill(gridLeft - 7, gridTop - 24, gridLeft + GRID * CELL + 7,
            gridTop + GRID * CELL + 7, 0xF0191723);
        graphics.centeredText(font, Component.literal("EDYTOR 15 × 15 — klikaj pola, aby rysować"),
            width / 2, gridTop - 17, 0xFFC5A5FF);
        super.extractRenderState(graphics, mouseX, mouseY, delta);
    }

    @Override
    public boolean isPauseScreen() { return false; }
}
