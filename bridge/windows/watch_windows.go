// YC Office Bridge 0.6. Per-user Windows Startup program. No console or administrator rights.
package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"time"
)

func main() {
	base := os.Getenv("LOCALAPPDATA")
	if base == "" {
		return
	}
	root := filepath.Join(base, "YC Office Bridge")
	enabled := func() bool { _, err := os.Stat(filepath.Join(root, "enabled")); return err == nil }
	for enabled() {
		cmd := exec.Command(filepath.Join(root, "node.exe"), "--experimental-strip-types", filepath.Join(root, "bridge", "server.mjs"))
		cmd.Dir = root
		cmd.SysProcAttr = &syscall.SysProcAttr{CreationFlags: 0x08000000}
		if cmd.Start() == nil {
			done := make(chan error, 1)
			go func() { done <- cmd.Wait() }()
		wait:
			for {
				select {
				case <-done:
					break wait
				case <-time.After(time.Second):
					if !enabled() {
						cmd.Process.Kill()
						<-done
						return
					}
				}
			}
		}
		for i := 0; i < 10 && enabled(); i++ {
			time.Sleep(time.Second)
		}
	}
}
