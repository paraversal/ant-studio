cask "ant-center" do
  version "0.1.0"
  sha256 "0000000000000000000000000000000000000000000000000000000000000000"

  url "https://github.com/paraversal/ant-center/releases/download/v#{version}/ant-center-#{version}.dmg"
  name "Ant Studio"
  desc "A desktop app made with kit"
  homepage "https://github.com/paraversal/ant-center"

  depends_on macos: :sonoma

  app "Ant Studio.app"

  zap trash: [
    "~/Library/Application Support/io.github.paraversal.ant-center",
    "~/Library/Caches/io.github.paraversal.ant-center",
    "~/Library/Logs/Ant Studio",
    "~/Library/Saved Application State/io.github.paraversal.ant-center.savedState",
  ]

  caveats <<~EOS
    Ant Studio is not signed or notarized. The first time you open it, macOS blocks it:
    open System Settings > Privacy & Security and click "Open Anyway", or run
      xattr -dr com.apple.quarantine /Applications/Ant Studio.app
  EOS
end
