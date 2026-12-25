package pl.kosmita.ai;

import java.util.ArrayList;
import java.util.List;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import net.minecraft.util.FormattedCharSequence;

public final class KosmitaScreen extends Screen {
    private final List<String> lines = new ArrayList<>();
    private EditBox input;

    public KosmitaScreen() {
        super(Component.translatable("kosmitaai.title"));
        lines.add(Component.translatable("kosmitaai.welcome").getString());
        lines.add(Component.translatable("kosmitaai.ask_anything").getString());
    }

    @Override
    protected void init() {
        int panelWidth = Math.min(360, this.width - 30);
        int left = (this.width - panelWidth) / 2;
        input = new EditBox(this.font, left + 12, this.height - 48, panelWidth - 104, 22,
            Component.translatable("kosmitaai.input"));
        input.setMaxLength(1000);
        addRenderableWidget(input);
        addRenderableWidget(Button.builder(Component.translatable("kosmitaai.send"), button -> send())
            .bounds(left + panelWidth - 84, this.height - 48, 72, 22).build());
        addRenderableWidget(Button.builder(Component.translatable("kosmitaai.clear"), button -> {
            lines.clear();
            KosmitaApi.clearHistory();
            lines.add(Component.translatable("kosmitaai.history_cleared").getString());
        }).bounds(left + panelWidth - 82, this.height - 78, 70, 20).build());
        setInitialFocus(input);
    }

    private void send() {
        String prompt = input.getValue().trim();
        if (prompt.isEmpty()) return;
        input.setValue("");
        lines.add(Component.translatable("kosmitaai.you", prompt).getString());
        lines.add(Component.translatable("kosmitaai.thinking").getString());
        String language = Minecraft.getInstance().getLanguageManager().getSelected();
        KosmitaApi.ask(prompt, language, answer -> Minecraft.getInstance().execute(() -> {
            if (!lines.isEmpty() && lines.get(lines.size() - 1)
                .equals(Component.translatable("kosmitaai.thinking").getString())) {
                lines.remove(lines.size() - 1);
            }
            lines.add(Component.translatable("kosmitaai.answer", answer).getString());
        }));
    }

    @Override
    public void extractRenderState(GuiGraphicsExtractor graphics, int mouseX, int mouseY, float delta) {
        int panelWidth = Math.min(360, this.width - 30);
        int left = (this.width - panelWidth) / 2;
        int top = 28;
        int bottom = this.height - 88;
        graphics.fill(left, top, left + panelWidth, bottom, 0xF0191723);
        graphics.fill(left, top, left + panelWidth, top + 3, 0xFF8957E5);
        graphics.text(this.font, Component.translatable("kosmitaai.title"), left + 12, top + 12, 0xFFC5A5FF);
        graphics.text(this.font, Component.translatable("kosmitaai.connected"), left + 12, top + 27, 0xFFAAA3B5);

        int textLeft = left + 12;
        int textWidth = panelWidth - 24;
        int textTop = top + 48;
        int lineHeight = 12;
        int maxLines = Math.max(1, (bottom - textTop - 8) / lineHeight);

        List<FormattedCharSequence> wrappedLines = new ArrayList<>();
        for (String message : lines) {
            wrappedLines.addAll(this.font.split(Component.literal(message), textWidth));
        }

        int start = Math.max(0, wrappedLines.size() - maxLines);
        int y = textTop;
        for (int i = start; i < wrappedLines.size(); i++) {
            FormattedCharSequence wrappedLine = wrappedLines.get(i);
            graphics.text(this.font, wrappedLine, textLeft, y, 0xFFC5A5FF);
            y += lineHeight;
        }
        super.extractRenderState(graphics, mouseX, mouseY, delta);
    }

    @Override
    public boolean isPauseScreen() {
        return false;
    }
}
