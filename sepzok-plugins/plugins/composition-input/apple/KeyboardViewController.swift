import UIKit

/// System keyboard. Shares App Group prefs with the main Sepzok app.
final class KeyboardViewController: UIInputViewController {
    private let keys = UIStackView()
    private var shifted = false

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .secondarySystemBackground
        keys.axis = .vertical
        keys.spacing = 6
        keys.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(keys)
        NSLayoutConstraint.activate([
            keys.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 6),
            keys.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -6),
            keys.topAnchor.constraint(equalTo: view.topAnchor, constant: 8),
            keys.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -8),
        ])
        rebuildKeys()
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        ImeStore.set("enabled", true)
        ImeStore.set("current", true)
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        ImeStore.set("current", false)
    }

    private func rebuildKeys() {
        keys.arrangedSubviews.forEach { $0.removeFromSuperview() }
        let rows = shifted
            ? ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"]
            : ["qwertyuiop", "asdfghjkl", "zxcvbnm"]
        for row in rows {
            keys.addArrangedSubview(keyRow(Array(row).map(String.init)))
        }
        keys.addArrangedSubview(actionRow())
    }

    private func keyRow(_ letters: [String]) -> UIStackView {
        let row = UIStackView()
        row.axis = .horizontal
        row.spacing = 4
        row.distribution = .fillEqually
        for letter in letters {
            row.addArrangedSubview(keyButton(letter) { [weak self] in
                self?.textDocumentProxy.insertText(letter)
            })
        }
        return row
    }

    private func actionRow() -> UIStackView {
        let row = UIStackView()
        row.axis = .horizontal
        row.spacing = 4
        row.distribution = .fill
        let shift = keyButton(shifted ? "abc" : "ABC") { [weak self] in
            guard let self else { return }
            self.shifted.toggle()
            self.rebuildKeys()
        }
        let space = keyButton("空格") { [weak self] in
            self?.textDocumentProxy.insertText(" ")
        }
        let del = keyButton("删除") { [weak self] in
            self?.textDocumentProxy.deleteBackward()
        }
        let next = nextKeyboardButton()
        shift.widthAnchor.constraint(equalToConstant: 52).isActive = true
        del.widthAnchor.constraint(equalToConstant: 52).isActive = true
        next.widthAnchor.constraint(equalToConstant: 64).isActive = true
        row.addArrangedSubview(shift)
        row.addArrangedSubview(space)
        row.addArrangedSubview(del)
        row.addArrangedSubview(next)
        return row
    }

    private func keyButton(_ title: String, action: @escaping () -> Void) -> UIButton {
        let btn = UIButton(type: .system)
        btn.setTitle(title, for: .normal)
        btn.titleLabel?.font = .preferredFont(forTextStyle: .body)
        btn.backgroundColor = .tertiarySystemBackground
        btn.layer.cornerRadius = 6
        btn.addAction(UIAction { _ in action() }, for: .touchUpInside)
        return btn
    }

    private func nextKeyboardButton() -> UIButton {
        let btn = UIButton(type: .system)
        btn.setTitle("下一项", for: .normal)
        btn.titleLabel?.font = .preferredFont(forTextStyle: .body)
        btn.backgroundColor = .tertiarySystemBackground
        btn.layer.cornerRadius = 6
        btn.addTarget(self, action: #selector(handleInputModeList(from:with:)), for: .allTouchEvents)
        return btn
    }
}
