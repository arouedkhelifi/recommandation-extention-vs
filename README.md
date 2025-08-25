# Code Recommendation Checker

AI-powered code recommendations for performance, efficiency, and environmental impact.

## Features

- Analyze your code for performance, efficiency, and environmental impact recommendations
- View detailed metrics and recommendations
- Track analysis history
- Support for multiple programming languages

## Requirements

- VS Code 1.60.0 or higher
- Running Code Recommendation Checker API server

## Extension Settings

This extension contributes the following settings:

* `codeRecommendationChecker.apiUrl`: API URL for the Code Recommendation Checker service
* `codeRecommendationChecker.language`: Language for recommendations (English or Français)

## Usage

1. Open a code file in VS Code
2. Right-click and select "Analyze Current File" or "Analyze Selected Code"
3. View the recommendations in the results panel
4. Access your analysis history from the Code Recommendations view in the Activity Bar

## Commands

* `Analyze Current File`: Analyze the currently open file
* `Analyze Selected Code`: Analyze the selected code
* `Show Analysis History`: Show the analysis history view

## Known Issues

- Large files may take longer to analyze
- Some language-specific recommendations may not be available for all languages
