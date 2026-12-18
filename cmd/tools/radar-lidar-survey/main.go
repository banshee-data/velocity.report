package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"

	"github.com/banshee-data/velocity.report/internal/lidar/storage/radarfusion"
	"github.com/banshee-data/velocity.report/internal/version"
)

func main() {
	input := flag.String("input", "", "path to a frozen survey JSON manifest")
	path := flag.String("db", "", "path to a disposable survey SQLite database")
	showVersion := flag.Bool("version", false, "print version and git commit")
	flag.Parse()
	if *showVersion {
		fmt.Printf("%s %s\n", version.Version, version.GitSHA)
		return
	}
	if err := run(context.Background(), *input, *path, os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run(ctx context.Context, input, path string, output io.Writer) error {
	if input == "" || path == "" {
		return errors.New("-input and -db are required")
	}
	file, err := os.Open(input)
	if err != nil {
		return err
	}
	defer file.Close()
	decoder := json.NewDecoder(file)
	decoder.DisallowUnknownFields()
	var survey radarfusion.Survey
	if err := decoder.Decode(&survey); err != nil {
		return fmt.Errorf("read survey manifest: %w", err)
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		return errors.New("survey manifest must contain one JSON object")
	}
	db, err := radarfusion.Open(ctx, path)
	if err != nil {
		return err
	}
	defer db.Close()
	summary, err := db.Import(ctx, survey, version.Version+"@"+version.GitSHA)
	if err != nil {
		return err
	}
	encoder := json.NewEncoder(output)
	encoder.SetIndent("", "  ")
	return encoder.Encode(summary)
}
