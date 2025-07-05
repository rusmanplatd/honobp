#!/bin/bash

# k6 Load Testing Script for HonoBP API
# Usage: ./run-tests.sh [scenario] [options]

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Default values
SCENARIO="smoke"
BASE_URL="http://localhost:3000"
VERBOSE=false
CLEANUP=true
OUTPUT_DIR="./results"

# Function to display usage
usage() {
    echo -e "${BLUE}k6 Load Testing Script for HonoBP API${NC}"
    echo ""
    echo "Usage: $0 [scenario] [options]"
    echo ""
    echo "Scenarios:"
    echo "  smoke         Quick smoke test (default)"
    echo "  load          Load testing"
    echo "  stress        Stress testing"
    echo "  spike         Spike testing"
    echo "  volume        Volume testing"
    echo "  soak          Soak testing"
    echo "  auth          Authentication focused testing"
    echo "  coverage      API coverage testing"
    echo ""
    echo "Options:"
    echo "  -u, --url URL           Base URL (default: http://localhost:3000)"
    echo "  -v, --verbose           Enable verbose logging"
    echo "  -n, --no-cleanup        Disable test data cleanup"
    echo "  -o, --output DIR        Output directory for reports (default: ./results)"
    echo "  -h, --help              Show this help message"
    echo ""
    echo "Examples:"
    echo "  $0 smoke"
    echo "  $0 load --url https://staging-api.com --verbose"
    echo "  $0 stress --no-cleanup --output ./stress-results"
}

# Function to check if k6 is installed
check_k6() {
    if ! command -v k6 &> /dev/null; then
        echo -e "${RED}Error: k6 is not installed or not in PATH${NC}"
        echo "Please install k6 from https://k6.io/docs/get-started/installation/"
        exit 1
    fi
}

# Function to check if API is accessible
check_api() {
    echo -e "${YELLOW}Checking API accessibility at ${BASE_URL}...${NC}"
    
    if curl -s -f "${BASE_URL}/health" > /dev/null 2>&1; then
        echo -e "${GREEN}✓ API is accessible${NC}"
    else
        echo -e "${RED}✗ API is not accessible at ${BASE_URL}${NC}"
        echo "Please ensure the API server is running and accessible."
        exit 1
    fi
}

# Function to create output directory
create_output_dir() {
    if [ ! -d "$OUTPUT_DIR" ]; then
        mkdir -p "$OUTPUT_DIR"
        echo -e "${GREEN}Created output directory: ${OUTPUT_DIR}${NC}"
    fi
}

# Function to run k6 test
run_test() {
    local scenario=$1
    local timestamp=$(date +"%Y%m%d_%H%M%S")
    local report_prefix="${OUTPUT_DIR}/${scenario}_${timestamp}"
    
    echo -e "${BLUE}Running ${scenario} test scenario...${NC}"
    echo -e "${YELLOW}Start time: $(date)${NC}"
    
    # Build k6 command
    local k6_cmd="k6 run"
    
    # Add environment variables
    k6_cmd="${k6_cmd} --env TEST_TYPE=${scenario}"
    k6_cmd="${k6_cmd} --env BASE_URL=${BASE_URL}"
    k6_cmd="${k6_cmd} --env CLEANUP_TEST_DATA=${CLEANUP}"
    
    if [ "$VERBOSE" = true ]; then
        k6_cmd="${k6_cmd} --env VERBOSE=true"
        k6_cmd="${k6_cmd} --env LOG_REQUESTS=true"
    fi
    
    # Add output options
    k6_cmd="${k6_cmd} --out json=${report_prefix}.json"
    k6_cmd="${k6_cmd} --summary-export=${report_prefix}_summary.json"
    
    # Add main test file
    k6_cmd="${k6_cmd} main.js"
    
    echo -e "${YELLOW}Command: ${k6_cmd}${NC}"
    echo ""
    
    # Run the test
    if eval $k6_cmd; then
        echo ""
        echo -e "${GREEN}✓ Test completed successfully${NC}"
        echo -e "${GREEN}Reports saved to: ${report_prefix}*${NC}"
    else
        echo ""
        echo -e "${RED}✗ Test failed${NC}"
        exit 1
    fi
    
    echo -e "${YELLOW}End time: $(date)${NC}"
}

# Function to display test summary
display_summary() {
    echo ""
    echo -e "${BLUE}=== Test Summary ===${NC}"
    echo "Scenario: $SCENARIO"
    echo "Base URL: $BASE_URL"
    echo "Verbose: $VERBOSE"
    echo "Cleanup: $CLEANUP"
    echo "Output Directory: $OUTPUT_DIR"
    echo ""
}

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        smoke|load|stress|spike|volume|soak|auth|coverage)
            SCENARIO="$1"
            shift
            ;;
        -u|--url)
            BASE_URL="$2"
            shift 2
            ;;
        -v|--verbose)
            VERBOSE=true
            shift
            ;;
        -n|--no-cleanup)
            CLEANUP=false
            shift
            ;;
        -o|--output)
            OUTPUT_DIR="$2"
            shift 2
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            echo -e "${RED}Unknown option: $1${NC}"
            usage
            exit 1
            ;;
    esac
done

# Main execution
main() {
    echo -e "${BLUE}🚀 HonoBP API Load Testing${NC}"
    echo ""
    
    # Check prerequisites
    check_k6
    check_api
    
    # Create output directory
    create_output_dir
    
    # Display summary
    display_summary
    
    # Run the test
    run_test "$SCENARIO"
    
    echo ""
    echo -e "${GREEN}🎉 Testing completed!${NC}"
    echo -e "${BLUE}Check the reports in: ${OUTPUT_DIR}${NC}"
}

# Run main function
main 