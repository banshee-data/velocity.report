//go:build pcap

// Command pcap-analyse audits a recorded Pandar40P packet stream.
package main

import (
	"os"

	"github.com/banshee-data/velocity.report/internal/cmd/lidar"
)

func main() {
	os.Exit(lidar.AnalyseMain(os.Args[1:]))
}
