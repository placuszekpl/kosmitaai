package pl.kosmita.ai;

import java.util.ArrayList;
import java.util.List;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

public final class KosmitaScreen extends Screen {
    private final List<String> lines = new ArrayList<>();
    private EditBox input;

    public KosmitaScreen() {
        super(Component.literal("KosmitaAI"));
        lines.add("Witaj! Jestem KosmitaAI.");
        lines.add("Zapytaj mnie o cokolwiek.");
    }

    @Override
    protected void init() {
        int panelWidth = Math.min(360, this.width - 30);
        int left = (this.width - panelWidth) / 2;
        input = new EditBox(this.font, left + 12, this.height - 48, panelWidth - 104, 22, Component.literal("Napisz wiadomość..."));
        input.setMaxLength(1000);
        addRenderableWidget(input);
        addRenderableWidget(Button.builder(Component.literal("Wyślij"), button -> send())
            .bounds(left + panelWidth - 84, this.height - 48, 72, 22).build());
        addRenderableWidget(Button.builder(Component.literal("Wyczyść"), button -> {
            lines.clear();
            KosmitaApi.clearHistory();
            lines.add("Historia rozmowy wyczyszczona.");
        }).bounds(left + panelWidth - 82, this.height - 78, 70, 20).build());
        setInitialFocus(input);
    }

    private void send() {
        String prompt = input.getValue().trim();
        if (prompt.isEmpty()) return;
        input.setValue("");
        lines.add("Ty: " + prompt);
        lines.add("KosmitaAI: piszę odpowiedź...");
        KosmitaApi.ask(prompt, answer -> Minecraft.getInstance().execute(() -> {
            if (!lines.isEmpty() && lines.get(lines.size() - 1).startsWith("KosmitaAI: piszę")) {
                lines.remove(lines.size() - 1);
            }
            lines.add("KosmitaAI: " + answer);
        }));
    }

    @Override
    public void render(GuiGraphics graphics, int mouseX, int mouseY, float delta) {
        this.renderBackground(graphics, mouseX, mouseY, delta);
        int panelWidth = Math.min(360, this.width - 30);
        int left = (this.width - panelWidth) / 2;
        int top = 28;
        int bottom = this.height - 88;
        graphics.fill(left, top, left + panelWidth, bottom, 0xF0191723);
        graphics.fill(left, top, left + panelWidth, top + 3, 0xFF8957E5);
        graphics.drawString(this.font, "KosmitaAI", left + 12, top + 12, 0xFFC5A5FF, false);
        graphics.drawString(this.font, "Połączono z KosmitaAI", left + 12, top + 27, 0xFFAAA3B5, false);

        int y = top + 48;
        int maxLines = Math.max(1, (bottom - y - 10) / 12);
        int start = Math.max(0, lines.size() - maxLines);
        for (int i = start; i < lines.size(); i++) {
            String line = lines.get(i);
            int color = line.startsWith("Ty:") ? 0xFFFFFFFF : 0xFFC5A5FF;
            graphics.drawString(this.font, line, left + 12, y, color, false);
            y += 12;
        }
        super.render(graphics, mouseX, mouseY, delta);
    }

    @Override
    public boolean isPauseScreen() {
        return false;
    }
}
